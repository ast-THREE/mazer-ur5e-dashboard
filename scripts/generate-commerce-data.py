#!/usr/bin/env python3
"""Generate the fixed, fictional e-commerce snapshot used by the Mazer assessment."""

import argparse
from datetime import date, datetime, time, timedelta, timezone
import json
from pathlib import Path
from random import Random


SEED = 30481
IST = timezone(timedelta(hours=5, minutes=30))
AS_OF = datetime(2026, 12, 11, tzinfo=IST)
START = AS_OF.date() - timedelta(days=90)

PRODUCTS = [
    ("AL-DSK-101", "Felt desk mat", "Desk essentials", 799, 42, 12),
    ("AL-DSK-102", "Oak monitor stand", "Desk essentials", 1899, 9, 12),
    ("AL-DSK-103", "Cork cable clips", "Desk essentials", 349, 82, 20),
    ("AL-DSK-104", "Aluminium laptop stand", "Desk essentials", 1599, 26, 10),
    ("AL-KIT-201", "Speckled ceramic mug set", "Kitchen and dining", 949, 19, 14),
    ("AL-KIT-202", "Acacia serving board", "Kitchen and dining", 1099, 17, 10),
    ("AL-KIT-203", "Reusable glass carafe", "Kitchen and dining", 699, 0, 9),
    ("AL-KIT-204", "Borosilicate lunch box", "Kitchen and dining", 1199, 13, 12),
    ("AL-TEX-301", "Cotton cushion cover", "Home textiles", 499, 44, 16),
    ("AL-TEX-302", "Woven cotton throw", "Home textiles", 1499, 8, 11),
    ("AL-TEX-303", "Linen table runner", "Home textiles", 849, 21, 10),
    ("AL-STO-401", "Canvas storage basket", "Storage", 699, 35, 15),
    ("AL-STO-402", "Bamboo drawer organiser", "Storage", 1299, 18, 10),
    ("AL-STO-403", "Stackable pantry jars", "Storage", 999, 7, 12),
    ("AL-LGT-501", "Rechargeable reading lamp", "Lighting", 1799, 15, 8),
    ("AL-LGT-502", "Frosted bedside lamp", "Lighting", 2399, 6, 9),
]

CITIES = [
    ("Bengaluru", "Karnataka"), ("Mumbai", "Maharashtra"),
    ("Delhi", "Delhi"), ("Hyderabad", "Telangana"), ("Pune", "Maharashtra"),
    ("Chennai", "Tamil Nadu"), ("Kolkata", "West Bengal"), ("Ahmedabad", "Gujarat"),
    ("Jaipur", "Rajasthan"), ("Kochi", "Kerala"), ("Lucknow", "Uttar Pradesh"),
    ("Indore", "Madhya Pradesh"),
]
CITY_WEIGHTS = (15, 13, 12, 10, 9, 8, 7, 6, 6, 5, 5, 4)
FIRST_NAMES = (
    "Aditi", "Amrita", "Ananya", "Arjun", "Dev", "Diya", "Esha", "Ishaan",
    "Kabir", "Kavya", "Leena", "Meera", "Naina", "Neha", "Nikhil", "Parth",
    "Reva", "Rohan", "Sana", "Shreya", "Tara", "Varun", "Vihaan", "Zoya",
)
LAST_NAMES = (
    "Anand", "Basu", "Bhat", "Chatterjee", "Desai", "Dutta", "Fernandes", "Garg",
    "Gill", "Iyer", "Jain", "Joshi", "Kapoor", "Khanna", "Kumar", "Mehta",
    "Menon", "Naik", "Patel", "Pillai", "Rao", "Shah", "Sharma", "Verma",
)
CHANNELS = ("online_store", "marketplace", "social")
RETURN_REASONS = ("arrived_damaged", "changed_mind", "wrong_item", "fit_or_size")
CANCELLATION_REASONS = ("customer_request", "payment_expired", "address_issue")


def iso(moment):
    return moment.isoformat(timespec="seconds")


def order_times(rng):
    times = []
    for day_number in range(90):
        day = START + timedelta(days=day_number)
        weekend = day.weekday() >= 5
        campaign = date(2026, 11, 26) <= day <= date(2026, 11, 30)
        mean = 2.8 + 1.0 * weekend + 3.4 * campaign + day_number * 0.008
        count = max(0, round(rng.gauss(mean, 1.15)))
        for _ in range(count):
            hour = int(rng.triangular(8, 23, 19))
            times.append(datetime.combine(day, time(hour, rng.randrange(60)), tzinfo=IST))
    return sorted(times)


def make_line_items(rng, catalog):
    available = list(catalog)
    count = rng.choices((1, 2, 3, 4), (52, 31, 14, 3))[0]
    items = []
    for _ in range(count):
        weights = [2.5 if product["unitPricePaise"] < 100000 else 1.0 for product in available]
        product = rng.choices(available, weights)[0]
        available.remove(product)
        quantity = rng.choices((1, 2, 3), (87, 11, 2))[0]
        items.append({
            "productId": product["id"], "quantity": quantity,
            "unitPricePaise": product["unitPricePaise"],
        })
    return items


def make_order(rng, index, ordered_at, customer, catalog):
    channel = rng.choices(CHANNELS, (66, 24, 10))[0]
    method = rng.choices(("upi", "card", "cash_on_delivery"), (56, 26, 18))[0]
    line_items = make_line_items(rng, catalog)
    subtotal = sum(line["quantity"] * line["unitPricePaise"] for line in line_items)
    campaign = date(2026, 11, 26) <= ordered_at.date() <= date(2026, 11, 30)
    discount_rate = rng.choices((0, 5, 10, 15), (18, 20, 47, 15) if campaign else (72, 16, 11, 1))[0]
    discount = subtotal * discount_rate // 100
    shipping = 5900 if subtotal - discount < 150000 else 0
    total = subtotal - discount + shipping

    transit_days = 1 if customer["city"] == "Bengaluru" else rng.choices((2, 3, 4), (34, 46, 20))[0]
    promised = ordered_at.date() + timedelta(days=transit_days + 2)
    shipped_at = ordered_at + timedelta(hours=rng.randint(16, 53))
    delay_days = rng.choices((0, 1, 2, 3), (82, 12, 5, 1))[0]
    delivered_at = shipped_at + timedelta(days=transit_days + delay_days, hours=rng.randint(1, 8))
    paid_at = delivered_at if method == "cash_on_delivery" else ordered_at + timedelta(minutes=rng.randint(1, 7))
    cancelled_at = ordered_at + timedelta(hours=rng.randint(2, 15))
    timeline = [{"event": "order_placed", "at": iso(ordered_at)}]
    paid, refunded = 0, 0
    reason = None

    def event(kind, at):
        timeline.append({"event": kind, "at": iso(at)})

    waiting_payment = method != "cash_on_delivery" and AS_OF - ordered_at < timedelta(hours=36) and rng.random() < 0.20
    if waiting_payment:
        status, payment = "pending", "pending"
    elif rng.random() < 0.047 and cancelled_at < AS_OF:
        status = "cancelled"
        reason = rng.choice(CANCELLATION_REASONS)
        event("cancelled", cancelled_at)
        if method != "cash_on_delivery" and reason != "payment_expired":
            event("payment_captured", paid_at)
            paid = total
            refund_at = cancelled_at + timedelta(hours=rng.randint(6, 42))
            if refund_at < AS_OF:
                event("refund_issued", refund_at)
                refunded, payment = total, "refunded"
            else:
                payment = "refund_pending"
        else:
            payment = "void"
    else:
        status, payment = "processing", "pending"
        if paid_at < AS_OF:
            event("payment_captured", paid_at)
            paid, payment = total, "paid"
        if shipped_at < AS_OF:
            event("shipped", shipped_at)
            status = "shipped"
        if delivered_at < AS_OF:
            event("delivered", delivered_at)
            status = "delivered"
            return_at = delivered_at + timedelta(days=rng.randint(2, 9))
            if return_at < AS_OF and rng.random() < 0.065:
                reason = rng.choice(RETURN_REASONS)
                event("returned", return_at)
                status = "returned"
                refund_at = return_at + timedelta(hours=rng.randint(8, 40))
                if refund_at < AS_OF:
                    event("refund_issued", refund_at)
                    refunded, payment = total, "refunded"
                else:
                    payment = "refund_pending"

    timeline.sort(key=lambda entry: entry["at"])
    return {
        "id": f"AL-{26000 + index}",
        "createdAt": iso(ordered_at),
        "customerId": customer["id"],
        "channel": channel,
        "status": status,
        "paymentMethod": method,
        "paymentStatus": payment,
        "promisedDeliveryDate": promised.isoformat(),
        "reason": reason,
        "lineItems": line_items,
        "subtotalPaise": subtotal,
        "discountPaise": discount,
        "shippingPaise": shipping,
        "totalPaise": total,
        "paidPaise": paid,
        "refundedPaise": refunded,
        "timeline": timeline,
    }


def snapshot():
    rng = Random(SEED)
    products = [
        {"id": sku, "name": name, "category": category, "unitPricePaise": price * 100,
         "stockOnHand": on_hand, "reorderPoint": reorder_point}
        for sku, name, category, price, on_hand, reorder_point in PRODUCTS
    ]
    names = [f"{first} {last}" for first in FIRST_NAMES for last in LAST_NAMES]
    rng.shuffle(names)
    customers = []
    orders = []
    for index, ordered_at in enumerate(order_times(rng), start=1):
        if customers and rng.random() < 0.27:
            customer = rng.choice(customers)
        else:
            city, state = rng.choices(CITIES, CITY_WEIGHTS)[0]
            customer = {"id": f"CUS-{len(customers) + 1:04d}", "name": names.pop(),
                        "city": city, "state": state}
            customers.append(customer)
        orders.append(make_order(rng, index, ordered_at, customer, products))
    return {
        "schemaVersion": 2,
        "source": {
            "kind": "synthetic",
            "business": "Alder & Loom",
            "description": "Fictional e-commerce orders and stock for a home and desk goods retailer.",
            "currency": "INR",
            "timeZone": "Asia/Kolkata",
            "periodStart": START.isoformat(),
            "periodEnd": (AS_OF.date() - timedelta(days=1)).isoformat(),
            "asOf": iso(AS_OF),
            "seed": SEED,
        },
        "products": products,
        "customers": customers,
        "orders": list(reversed(orders)),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    default = Path(__file__).resolve().parents[1] / "src/static/commerce-data.json"
    parser.add_argument("--output", type=Path, default=default)
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(snapshot(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
