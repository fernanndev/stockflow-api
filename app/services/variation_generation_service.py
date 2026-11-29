from dataclasses import dataclass
from itertools import product as cross_product

from sqlalchemy.orm import Session

from app.models.product import Product
from app.models.variation import Variation
from app.models.variation_type import VariationOption
from app.repositories.product import ProductRepository
from app.repositories.variation import VariationRepository
from app.repositories.variation_type import VariationTypeRepository
from app.schemas.variation_generation import (
    GenerationPreview,
    GenerationResult,
    PlannedVariation,
    VariationGenerate,
)
from app.services.product_service import DEFAULT_VARIATION_NAME
from app.services.variation_naming import build_variation_name

# a safety net against a typo that would create thousands of rows
MAX_COMBINATIONS = 300


@dataclass
class _Planned:
    name: str
    options: list[VariationOption]
    exists: bool


class VariationGenerationService:
    """Creates every combination of the chosen options as a variation of a product."""

    def __init__(self, db: Session, store_id: int):
        self.db = db
        self.store_id = store_id
        self.product_repository = ProductRepository(db, store_id)
        self.variation_repository = VariationRepository(db, store_id)
        self.type_repository = VariationTypeRepository(db, store_id)

    def preview(self, product_id: int, data: VariationGenerate) -> GenerationPreview:
        product = self._get_product(product_id)
        planned = self._plan(product, data)
        to_create = [item for item in planned if not item.exists]

        return GenerationPreview(
            total=len(planned),
            to_create=len(to_create),
            existing=len(planned) - len(to_create),
            removes_default=bool(to_create) and self._default_is_removable(product),
            variations=[
                PlannedVariation(
                    name=item.name,
                    option_ids=[option.id for option in item.options],
                    exists=item.exists,
                )
                for item in planned
            ],
        )

    def generate(self, product_id: int, data: VariationGenerate) -> GenerationResult:
        product = self._get_product(product_id)
        planned = self._plan(product, data)
        to_create = [item for item in planned if not item.exists]

        # the empty "Padrão" variation only makes sense for a product with no variations
        removed_default = bool(to_create) and self._default_is_removable(product)

        if removed_default:
            self.variation_repository.delete(product.variations[0])

        for item in to_create:
            self.variation_repository.create(
                Variation(
                    product_id=product.id,
                    name=item.name,
                    store_id=self.store_id,
                    options=item.options,
                )
            )

        self.db.commit()
        self.db.refresh(product)

        return GenerationResult(
            created=len(to_create),
            skipped=len(planned) - len(to_create),
            removed_default=removed_default,
            variations=product.variations,
        )

    def _get_product(self, product_id: int) -> Product:
        product = self.product_repository.get_by_id(product_id)

        if not product:
            raise ValueError("Product not found.")

        return product

    def _plan(self, product: Product, data: VariationGenerate) -> list[_Planned]:
        type_ids = [item.type_id for item in data.types]

        if len(type_ids) != len(set(type_ids)):
            raise ValueError("The same variation type was informed twice.")

        # for each chosen type, the chosen options in the order of the type
        groups: list[list[VariationOption]] = []

        for item in sorted(data.types, key=lambda item: item.type_id):
            variation_type = self.type_repository.get_by_id(item.type_id)

            if not variation_type:
                raise ValueError("Variation type not found.")

            wanted = set(item.option_ids)

            if len(wanted) != len(item.option_ids):
                raise ValueError("The same option was informed twice.")

            chosen = [option for option in variation_type.options if option.id in wanted]

            if len(chosen) != len(wanted):
                raise ValueError("An option does not belong to its type.")

            groups.append(chosen)

        total = 1

        for group in groups:
            total *= len(group)

        if total > MAX_COMBINATIONS:
            raise ValueError(f"Too many combinations ({total}). The limit is {MAX_COMBINATIONS}.")

        existing_names = {variation.name.lower() for variation in product.variations}
        existing_combinations = {
            frozenset(option.id for option in variation.options)
            for variation in product.variations
            if variation.options
        }

        planned = []

        for combination in cross_product(*groups):
            options = list(combination)
            name = build_variation_name(options)
            exists = (
                name.lower() in existing_names
                or frozenset(option.id for option in options) in existing_combinations
            )

            planned.append(_Planned(name=name, options=options, exists=exists))

        return planned

    def _default_is_removable(self, product: Product) -> bool:
        if len(product.variations) != 1:
            return False

        only = product.variations[0]

        return (
            only.name == DEFAULT_VARIATION_NAME
            and not only.options
            and only.stock_quantity == 0
            and self.variation_repository.count_movements(only.id) == 0
        )
