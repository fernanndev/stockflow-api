"""Loads the made-up store of the public demo (a clothing and supplements store).

    docker compose -f docker-compose.demo.yml exec demo-api python -m app.seed_demo

It runs on an EMPTY demo database (deploy/demo-reset.sh wipes it first). Everything is created
through the API itself, like a person using the system would, so the data is always valid.
Only the dates are adjusted afterwards: the sales are spread over the last weeks and the
products get an age, so the dashboard, the result screen and the "stalled" badge have
something to show.
"""
import json
import os
import random
import secrets
import shutil
import urllib.error
import urllib.request
import uuid
from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import text

from app.core.config import settings
from app.core.storage import UPLOAD_DIR
from app.create_user import create_user
from app.database.session import SessionLocal

API_URL = os.environ.get("SEED_API_URL", "http://127.0.0.1:8000")

# the same data every night, so the demo looks the same to everyone
rng = random.Random(2026)

# flat drawings made by deploy/make_demo_images.py. Visitors cannot upload photos in the demo
# (see app/core/demo.py), so the products already come with these illustrations: the screens
# show a picture, like a real store with photos
IMAGES = Path(__file__).resolve().parent / "demo_images"
PHOTOS = {
    "Camiseta Dry Fit": "camiseta.png",
    "Legging Cintura Alta": "legging.png",
    "Whey Protein 900g": "whey.png",
    "Creatina 300g": "creatina.png",
    "Pasta de Amendoim 500g": "amendoim.png",
    "Tênis Running": "tenis.png",
    "Garrafa Térmica 1L": "garrafa.png",
    "Boné Sport": "bone.png",
}


def copy_image(file_name: str) -> str:
    """Puts a drawing in the uploads folder with its own name, like an upload would."""
    stored = f"{uuid.uuid4().hex}.png"
    shutil.copyfile(IMAGES / file_name, UPLOAD_DIR / stored)

    return stored


class Api:
    def __init__(self) -> None:
        self.token: str | None = None

    def call(self, method: str, path: str, body: dict | None = None):
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(API_URL + path, data=data, method=method)
        request.add_header("Content-Type", "application/json")

        if self.token:
            request.add_header("Authorization", f"Bearer {self.token}")

        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                raw = response.read()
        except urllib.error.HTTPError as error:
            raise SystemExit(f"{method} {path} failed ({error.code}): {error.read().decode()}")

        return json.loads(raw) if raw else None


def in_days(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat()


def option_ids(kind: dict, names: list[str]) -> list[int]:
    by_name = {option["name"]: option["id"] for option in kind["options"]}

    return [by_name[name] for name in names]


def main() -> None:
    # --- the shared demo user (nobody knows its password: the demo button logs in directly) ---
    with SessionLocal() as db:
        try:
            create_user(db, "Demonstração", settings.demo_email, secrets.token_urlsafe(24))
        except ValueError:
            pass  # already there

    api = Api()
    api.token = api.call("POST", "/demo/login")["access_token"]

    if api.call("GET", "/products/"):
        raise SystemExit("The demo already has data. Run deploy/demo-reset.sh to start over.")

    api.call(
        "PUT",
        "/store/",
        {
            "name": "Loja Demo",
            "primary_color": "#0f766e",
            "background_color": "#f8fafc",
            "surface_color": "#ffffff",
        },
    )

    # --- categories and variation types ---
    category = {
        name: api.call("POST", "/categories/", {"name": name})["id"]
        for name in ["Vestuário", "Suplementos", "Calçados", "Acessórios"]
    }

    size = api.call("POST", "/variation-types/", {"name": "Tamanho", "options": ["P", "M", "G", "GG"]})
    color = api.call(
        "POST", "/variation-types/", {"name": "Cor", "options": ["Preto", "Branco", "Azul", "Rosa"]}
    )
    flavor = api.call(
        "POST", "/variation-types/", {"name": "Sabor", "options": ["Chocolate", "Baunilha", "Morango"]}
    )
    shoe = api.call(
        "POST", "/variation-types/", {"name": "Número", "options": ["38", "39", "40", "41", "42"]}
    )

    # lines the fake sales can pick from: {product_id, variation_id, label, price, stock}
    catalog: list[dict] = []
    product_ids: list[int] = []
    product_names: dict[int, str] = {}

    def product(name, cat, price, cost, minimum=2, card=None, description=None, stock=0, expires=None):
        body = {
            "name": name,
            "description": description,
            "price": price,
            "cost_price": cost,
            "stock_quantity": stock,
            "minimum_stock": minimum,
            "category_id": category[cat],
            "expiration_date": expires,
        }

        if card:
            body["card_price"] = card

        created = api.call("POST", "/products/", body)
        product_ids.append(created["id"])
        product_names[created["id"]] = name

        return created

    def stock_in(created, variation, quantity, expires=None):
        if quantity <= 0:
            return

        body = {
            "product_id": created["id"],
            "variation_id": variation["id"],
            "type": "in",
            "quantity": quantity,
        }

        if expires:
            body["expiration_date"] = expires

        api.call("POST", "/stock-movements/", body)

    def sellable(created, variation, quantity, label=None):
        catalog.append(
            {
                "product_id": created["id"],
                "variation_id": variation["id"],
                "label": label or created["name"],
                "price": created["price"],
                "stock": quantity,
            }
        )

    def with_variations(created, groups, expiry_by_label=None, allow_empty=True):
        """Generates the combinations and gives each one some stock."""
        generated = None

        for group in groups:
            generated = api.call(
                "POST",
                f"/products/{created['id']}/variations/generate",
                {"types": [{"type_id": kind["id"], "option_ids": ids} for kind, ids in group]},
            )

        for variation in generated["variations"]:
            quantity = rng.choice([0, 2, 3, 4, 5, 6, 8, 10, 12] if allow_empty else [3, 4, 5, 6, 8, 10])
            expires = (expiry_by_label or {}).get(variation["name"])

            stock_in(created, variation, quantity, expires)
            sellable(created, variation, quantity, f"{created['name']} ({variation['name']})")

    # --- products with Tamanho x Cor: each size has its own colors ---
    shirt = product(
        "Camiseta Dry Fit",
        "Vestuário",
        59.90,
        22.00,
        description="Tecido leve que seca rápido.",
    )
    with_variations(
        shirt,
        [
            [(size, option_ids(size, ["P", "M", "G", "GG"])), (color, option_ids(color, ["Preto", "Branco"]))],
            [(size, option_ids(size, ["M", "G"])), (color, option_ids(color, ["Azul"]))],
        ],
    )

    leggings = product("Legging Cintura Alta", "Vestuário", 89.90, 38.00, card=99.00)
    with_variations(
        leggings,
        [[(size, option_ids(size, ["P", "M", "G"])), (color, option_ids(color, ["Preto", "Rosa"]))]],
    )

    # --- supplements, with expiration dates (one of them is about to expire) ---
    whey = product("Whey Protein 900g", "Suplementos", 149.90, 85.00, description="Proteína concentrada.")
    with_variations(
        whey,
        [[(flavor, option_ids(flavor, ["Chocolate", "Baunilha", "Morango"]))]],
        expiry_by_label={"Chocolate": in_days(240), "Baunilha": in_days(18), "Morango": in_days(300)},
        allow_empty=False,
    )

    creatine = product(
        "Creatina 300g", "Suplementos", 99.90, 55.00, minimum=5, stock=3, expires=in_days(420)
    )
    # not sold in the fake sales: it stays at 3 units (minimum 5) to show the low stock alert

    # a product nobody buys: it shows up as "stalled" in the products screens
    peanut = product(
        "Pasta de Amendoim 500g", "Suplementos", 32.90, 15.00, stock=14, expires=in_days(90)
    )

    # --- shoes, single products and an empty one ---
    sneaker = product("Tênis Running", "Calçados", 249.90, 130.00, card=269.00)
    with_variations(sneaker, [[(shoe, option_ids(shoe, ["38", "39", "40", "41", "42"]))]])

    bottle = product("Garrafa Térmica 1L", "Acessórios", 39.90, 15.00, stock=20, card=45.00)
    sellable(bottle, bottle["variations"][0], 20)

    product("Boné Sport", "Acessórios", 49.90, 18.00, stock=0)  # out of stock, on purpose

    # --- customers ---
    customers = [
        api.call("POST", "/customers/", {"name": name, "phone": phone, "notes": note})["id"]
        for name, phone, note in [
            ("Maria Silva", "11900000001", "Treina de manhã."),
            ("João Souza", "11900000002", None),
            ("Carla Lima", "11900000003", "Prefere pagar no Pix."),
            ("Rafael Costa", "11900000004", None),
        ]
    ]

    # --- sales over the last weeks ---
    remaining = {line["variation_id"]: line["stock"] for line in catalog}
    sale_ids: list[int] = []

    for number in range(26):
        available = [line for line in catalog if remaining[line["variation_id"]] > 0]
        picked = rng.sample(available, k=min(rng.choice([1, 1, 2, 3]), len(available)))

        items = []
        total = 0.0

        for line in picked:
            quantity = min(rng.choice([1, 1, 1, 2]), remaining[line["variation_id"]])
            remaining[line["variation_id"]] -= quantity
            items.append(
                {
                    "product_id": line["product_id"],
                    "variation_id": line["variation_id"],
                    "quantity": quantity,
                }
            )
            total += line["price"] * quantity

        # one sale with a gift, so the "gifts" card of the result screen has something
        if number == 8 and available:
            gift = next(
                (line for line in available if remaining[line["variation_id"]] > 0 and line not in picked),
                None,
            )

            if gift:
                remaining[gift["variation_id"]] -= 1
                items.append(
                    {
                        "product_id": gift["product_id"],
                        "variation_id": gift["variation_id"],
                        "quantity": 1,
                        "is_gift": True,
                    }
                )

        total = round(total, 2)
        customer = rng.choice(customers + [None, None])
        method = rng.choice(["pix", "pix", "cash", "credit_card", "debit_card"])
        payments = [{"amount": total, "method": method}]

        # two open "fiado" sales: half paid, with the customer registered
        if number in (20, 24):
            customer = customers[number % len(customers)]
            payments = [{"amount": round(total / 2, 2), "method": "pix"}]

        sale = api.call(
            "POST",
            "/sales/",
            {"customer_id": customer, "items": items, "payments": payments},
        )
        sale_ids.append(sale["id"])

    # --- dates: sales spread over 25 days, products with an age ---
    with SessionLocal() as db:
        for position, sale_id in enumerate(sale_ids):
            days = 25 - position
            hours = rng.randint(0, 9)
            params = {"id": sale_id, "days": max(days, 0), "hours": hours}

            db.execute(
                text(
                    "UPDATE sales SET created_at = now() - make_interval(days => :days, hours => :hours) "
                    "WHERE id = :id"
                ),
                params,
            )
            db.execute(
                text(
                    "UPDATE sale_payments SET created_at = "
                    "(SELECT created_at FROM sales WHERE sales.id = sale_payments.sale_id) "
                    "WHERE sale_id = :id"
                ),
                params,
            )
            db.execute(
                text(
                    "UPDATE stock_movements SET created_at = "
                    "(SELECT created_at FROM sales WHERE sales.id = stock_movements.sale_id) "
                    "WHERE sale_id = :id"
                ),
                params,
            )

        for product_id in product_ids:
            age = 45 if product_id == peanut["id"] else rng.randint(26, 70)
            db.execute(
                text("UPDATE products SET created_at = now() - make_interval(days => :age) WHERE id = :id"),
                {"id": product_id, "age": age},
            )

        # the illustrations and the store logo (files copied, columns filled directly)
        for product_id, name in product_names.items():
            if name in PHOTOS:
                db.execute(
                    text("UPDATE products SET image_path = :path WHERE id = :id"),
                    {"id": product_id, "path": copy_image(PHOTOS[name])},
                )

        db.execute(
            text("UPDATE stores SET logo_path = :path WHERE name = 'Loja Demo'"),
            {"path": copy_image("logo.png")},
        )

        db.commit()

    print(
        f"Demo ready: {len(product_ids)} products, {len(customers)} customers, {len(sale_ids)} sales."
    )


if __name__ == "__main__":
    main()
