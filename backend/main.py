import json
import os
from pathlib import Path
from uuid import UUID

import httpx
import pandas as pd
import xgboost as xgb
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware

MODELS = Path(__file__).resolve().parent.parent / "models"
COLUMNS = json.loads((MODELS / "feature_columns.json").read_text())
model = xgb.Booster()
model.load_model(MODELS / "xgboost_sales_model.json")

URL = os.environ["SUPABASE_URL"]
KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]

# The sample history ends November 2026, so we forecast December 2026
TARGET = pd.Timestamp("2026-12-01")
LAGS = [(TARGET - pd.DateOffset(months=n)).strftime("%Y-%m-%d") for n in (1, 2, 3)]

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"],
                   allow_methods=["GET"], allow_headers=["Authorization"])


def query(table: str, params: dict, token: str):
    # Uses the caller's own token, so Row Level Security applies
    res = httpx.get(f"{URL}/rest/v1/{table}", params=params,
                    headers={"apikey": KEY, "Authorization": token})
    if res.status_code != 200:
        raise HTTPException(res.status_code, "Could not read data")
    return res.json()


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/forecast/{business_id}")
def forecast(business_id: UUID, authorization: str = Header()):
    products = query("products", {
        "business_id": f"eq.{business_id}", "is_active": "eq.true",
        "select": "id,name,model_sku,stock,categories(name)"}, authorization)
    history = query("monthly_sales_history", {
        "business_id": f"eq.{business_id}", "month": f"in.({','.join(LAGS)})",
        "select": "product_id,month,units"}, authorization)
    units = {(h["product_id"], h["month"]): h["units"] for h in history}

    rows, known, unavailable = [], [], []
    for p in products:
        category = (p["categories"] or {}).get("name")
        lags = [units.get((p["id"], m)) for m in LAGS]
        if (f"Product_ID_{p['model_sku']}" not in COLUMNS
                or f"Category_{category}" not in COLUMNS or None in lags):
            unavailable.append(p["name"])
            continue
        known.append(p)
        rows.append({
            "Product_ID": p["model_sku"], "Category": category,
            "Year": TARGET.year, "Month": TARGET.month,
            "Previous_Month_Sales": lags[0], "Sales_2_Months_Ago": lags[1],
            "Sales_3_Months_Ago": lags[2], "Avg_Sales_Last_3_Months": sum(lags) / 3,
        })

    items = []
    if rows:
        X = pd.get_dummies(pd.DataFrame(rows), columns=["Product_ID", "Category"], dtype=int)
        data = X.reindex(columns=COLUMNS, fill_value=0).to_numpy(dtype=float)
        preds = model.predict(xgb.DMatrix(data, feature_names=COLUMNS))
        for p, pred in zip(known, preds):
            items.append({"id": p["id"], "name": p["name"], "stock": p["stock"],
                          "forecast": max(0, round(float(pred)))})

    return {"month": TARGET.strftime("%Y-%m"), "items": items, "unavailable": unavailable}