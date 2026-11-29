import re
import unicodedata

from sqlalchemy.orm import Session

from app.models.product import Product
from app.models.variation_type import VariationOption
from app.repositories.product import ProductRepository
from app.repositories.variation_type import VariationTypeRepository
from app.schemas.variation_conversion import (
    ConversionResult,
    ConversionSuggestion,
    VariationConvert,
)
from app.services.product_service import DEFAULT_VARIATION_NAME
from app.services.variation_naming import build_variation_name


def normalize(text: str) -> str:
    """Lowercase, no accents, no punctuation: "Rosa-Bebê" -> "rosa bebe"."""
    without_accents = "".join(
        char
        for char in unicodedata.normalize("NFD", text.lower())
        if not unicodedata.combining(char)
    )

    return re.sub(r"[^a-z0-9]+", " ", without_accents).strip()


class VariationConversionService:
    """Turns old, hand-typed variations ("G Preta") into variations made of options."""

    def __init__(self, db: Session, store_id: int):
        self.db = db
        self.store_id = store_id
        self.product_repository = ProductRepository(db, store_id)
        self.type_repository = VariationTypeRepository(db, store_id)

    def suggest(self, product_id: int) -> list[ConversionSuggestion]:
        product = self._get_product(product_id)
        options = [option for t in self.type_repository.list_all() for option in t.options]

        return [
            self._match(variation.id, variation.name, options)
            for variation in product.variations
            if self._is_convertible(variation)
        ]

    def convert(self, product_id: int, data: VariationConvert) -> ConversionResult:
        product = self._get_product(product_id)
        by_id = {variation.id: variation for variation in product.variations}

        chosen: dict[int, list[VariationOption]] = {}

        for item in data.items:
            variation = by_id.get(item.variation_id)

            if not variation:
                raise ValueError("Variation not found.")

            if item.variation_id in chosen:
                raise ValueError("The same variation was informed twice.")

            if variation.options:
                raise ValueError(f'"{variation.name}" is already made of options.')

            options = self.type_repository.get_options(item.option_ids)

            if len(options) != len(set(item.option_ids)):
                raise ValueError("Option not found.")

            if len({option.type_id for option in options}) != len(options):
                raise ValueError("Use only one option of each type.")

            chosen[item.variation_id] = options

        self._ensure_no_duplicates(product, chosen)

        for variation_id, options in chosen.items():
            variation = by_id[variation_id]
            variation.name = build_variation_name(options)
            variation.options = options

        self.db.commit()
        self.db.refresh(product)

        return ConversionResult(converted=len(chosen), variations=product.variations)

    def _get_product(self, product_id: int) -> Product:
        product = self.product_repository.get_by_id(product_id)

        if not product:
            raise ValueError("Product not found.")

        return product

    @staticmethod
    def _is_convertible(variation) -> bool:
        return not variation.options and variation.name != DEFAULT_VARIATION_NAME

    @staticmethod
    def _match(variation_id: int, name: str, options: list[VariationOption]) -> ConversionSuggestion:
        """Finds, inside the typed name, the options of the store (longest names first,
        so "Azul Marinho" wins over "Azul")."""
        remaining = f" {normalize(name)} "
        found: list[VariationOption] = []
        ambiguous = False

        for option in sorted(options, key=lambda o: len(normalize(o.name)), reverse=True):
            needle = f" {normalize(option.name)} "

            if needle not in remaining:
                continue

            # the same word is an option of two different types: it cannot be decided
            twins = [o for o in options if o.id != option.id and normalize(o.name) == normalize(option.name)]

            if twins:
                ambiguous = True

            remaining = remaining.replace(needle, " ", 1)
            found.append(option)

        types_are_distinct = len({option.type_id for option in found}) == len(found)
        matched = bool(found) and not remaining.strip() and types_are_distinct and not ambiguous

        return ConversionSuggestion(
            variation_id=variation_id,
            name=name,
            option_ids=[option.id for option in sorted(found, key=lambda o: o.type_id)],
            matched=matched,
        )

    @staticmethod
    def _ensure_no_duplicates(product: Product, chosen: dict[int, list[VariationOption]]) -> None:
        names = set()
        combinations = set()

        for variation in product.variations:
            options = chosen.get(variation.id, variation.options)
            name = build_variation_name(options) if variation.id in chosen else variation.name

            if name.lower() in names:
                raise ValueError(f'Two variations would end up called "{name}".')

            names.add(name.lower())

            if options:
                combination = frozenset(option.id for option in options)

                if combination in combinations:
                    raise ValueError(f'Two variations would end up with the same options ("{name}").')

                combinations.add(combination)
