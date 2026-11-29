from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth.dependecies import get_current_user
from app.auth.store import get_current_store
from app.database.dependencies import get_db
from app.models.store import Store
from app.schemas.variation_type import (
    OptionCreate,
    OptionOrder,
    OptionResponse,
    OptionUpdate,
    VariationTypeCreate,
    VariationTypeResponse,
    VariationTypeUpdate,
)
from app.services.variation_type_service import VariationTypeService

router = APIRouter(
    tags=["Variation types"],
    dependencies=[Depends(get_current_user)],
)


def _not_found_or_bad_request(error: ValueError) -> HTTPException:
    message = str(error)
    code = 404 if message.endswith("not found.") else 400

    return HTTPException(status_code=code, detail=message)


@router.get("/variation-types/", response_model=list[VariationTypeResponse])
def list_variation_types(
    store: Store = Depends(get_current_store),
    db: Session = Depends(get_db),
):
    return VariationTypeService(db, store.id).list_all()


@router.post(
    "/variation-types/",
    response_model=VariationTypeResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_variation_type(
    data: VariationTypeCreate,
    store: Store = Depends(get_current_store),
    db: Session = Depends(get_db),
):
    try:
        return VariationTypeService(db, store.id).create(data)
    except ValueError as e:
        raise _not_found_or_bad_request(e)


@router.put("/variation-types/{type_id}", response_model=VariationTypeResponse)
def update_variation_type(
    type_id: int,
    data: VariationTypeUpdate,
    store: Store = Depends(get_current_store),
    db: Session = Depends(get_db),
):
    try:
        return VariationTypeService(db, store.id).update(type_id, data)
    except ValueError as e:
        raise _not_found_or_bad_request(e)


@router.delete("/variation-types/{type_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_variation_type(
    type_id: int,
    store: Store = Depends(get_current_store),
    db: Session = Depends(get_db),
):
    try:
        VariationTypeService(db, store.id).delete(type_id)
    except ValueError as e:
        raise _not_found_or_bad_request(e)


@router.post(
    "/variation-types/{type_id}/options",
    response_model=OptionResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_option(
    type_id: int,
    data: OptionCreate,
    store: Store = Depends(get_current_store),
    db: Session = Depends(get_db),
):
    try:
        return VariationTypeService(db, store.id).add_option(type_id, data)
    except ValueError as e:
        raise _not_found_or_bad_request(e)


@router.put("/variation-types/{type_id}/options/order", response_model=VariationTypeResponse)
def reorder_options(
    type_id: int,
    data: OptionOrder,
    store: Store = Depends(get_current_store),
    db: Session = Depends(get_db),
):
    try:
        return VariationTypeService(db, store.id).reorder_options(type_id, data)
    except ValueError as e:
        raise _not_found_or_bad_request(e)


@router.put("/variation-options/{option_id}", response_model=OptionResponse)
def rename_option(
    option_id: int,
    data: OptionUpdate,
    store: Store = Depends(get_current_store),
    db: Session = Depends(get_db),
):
    try:
        return VariationTypeService(db, store.id).rename_option(option_id, data)
    except ValueError as e:
        raise _not_found_or_bad_request(e)


@router.delete("/variation-options/{option_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_option(
    option_id: int,
    store: Store = Depends(get_current_store),
    db: Session = Depends(get_db),
):
    try:
        VariationTypeService(db, store.id).delete_option(option_id)
    except ValueError as e:
        raise _not_found_or_bad_request(e)