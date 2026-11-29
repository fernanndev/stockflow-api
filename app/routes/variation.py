from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth.dependecies import get_current_user
from app.auth.store import get_current_store
from app.database.dependencies import get_db
from app.models.store import Store
from app.schemas.variation import VariationCreate, VariationResponse, VariationUpdate
from app.schemas.variation_generation import GenerationPreview, GenerationResult, VariationGenerate
from app.schemas.variation_conversion import ConversionResult, ConversionSuggestion, VariationConvert
from app.services.variation_conversion_service import VariationConversionService
from app.services.variation_generation_service import VariationGenerationService
from app.services.variation_service import VariationService

router = APIRouter(
    tags=["Variations"],
    dependencies=[Depends(get_current_user)],
)


@router.post("/products/{product_id}/variations", response_model=VariationResponse, status_code=status.HTTP_201_CREATED,)
def create_variation(product_id: int, data: VariationCreate, store: Store = Depends(get_current_store), db: Session = Depends(get_db)):
    try:
        return VariationService(db, store.id).create(product_id, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/variations/{variation_id}", response_model=VariationResponse)
def update_variation(variation_id: int, data: VariationUpdate, store: Store = Depends(get_current_store), db: Session = Depends(get_db)):
    try:
        return VariationService(db, store.id).update(variation_id, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/variations/{variation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_variation(variation_id: int, store: Store = Depends(get_current_store), db: Session = Depends(get_db)):
    try:
        VariationService(db, store.id).delete(variation_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/products/{product_id}/variations/generate/preview", response_model=GenerationPreview)
def preview_variations(product_id: int, data: VariationGenerate, store: Store = Depends(get_current_store), db: Session = Depends(get_db)):
    try:
        return VariationGenerationService(db, store.id).preview(product_id, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/products/{product_id}/variations/generate", response_model=GenerationResult, status_code=status.HTTP_201_CREATED,)
def generate_variations(product_id: int, data: VariationGenerate, store: Store = Depends(get_current_store), db: Session = Depends(get_db)):
    try:
        return VariationGenerationService(db, store.id).generate(product_id, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/products/{product_id}/variations/conversion", response_model=list[ConversionSuggestion])
def suggest_conversion(product_id: int, store: Store = Depends(get_current_store), db: Session = Depends(get_db)):
    try:
        return VariationConversionService(db, store.id).suggest(product_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/products/{product_id}/variations/convert", response_model=ConversionResult)
def convert_variations(product_id: int, data: VariationConvert, store: Store = Depends(get_current_store), db: Session = Depends(get_db)):
    try:
        return VariationConversionService(db, store.id).convert(product_id, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

