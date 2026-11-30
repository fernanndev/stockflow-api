import pytest
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.core.demo import is_blocked_in_demo
from app.schemas.user import UserCreate
from app.services.user_service import UserService


@pytest.fixture()
def demo_on(monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)


@pytest.fixture()
def demo_user(engine):
    with sessionmaker(bind=engine)() as session:
        UserService(session).create(
            UserCreate(name="Demo", email=settings.demo_email, password="a-long-random-password")
        )


@pytest.mark.parametrize(
    "method, path",
    [
        ("POST", "/auth/change-password"),
        ("POST", "/products/3/image"),
        ("DELETE", "/products/3/image"),
        ("POST", "/packagings/2/image"),
        ("POST", "/store/logo"),
        ("DELETE", "/store/logo"),
        ("POST", "/stores/"),
        ("POST", "/users/"),
    ],
)
def test_these_changes_are_blocked_in_the_demo(method, path):
    assert is_blocked_in_demo(method, path)


@pytest.mark.parametrize(
    "method, path",
    [
        ("GET", "/products/"),
        ("GET", "/stores/"),
        ("GET", "/users/"),
        ("POST", "/products/"),
        ("POST", "/sales/"),
        ("PUT", "/store/"),
        ("POST", "/demo/login"),
        ("POST", "/auth/login"),
    ],
)
def test_everything_else_works_in_the_demo(method, path):
    # GET /users/ is only a read; the routes themselves keep their own protection
    assert not is_blocked_in_demo(method, path)


def test_demo_info_says_it_is_off_by_default(client):
    response = client.get("/demo/")

    assert response.status_code == 200
    assert response.json() == {"enabled": False}


def test_demo_login_does_not_exist_outside_the_demo(client, demo_user):
    assert client.post("/demo/login").status_code == 404


def test_demo_login_gives_a_working_token(client, demo_on, demo_user):
    assert client.get("/demo/").json() == {"enabled": True}

    response = client.post("/demo/login")

    assert response.status_code == 200
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    assert client.get("/products/", headers=headers).status_code == 200


def test_demo_login_waits_while_the_demo_is_being_loaded(client, demo_on):
    assert client.post("/demo/login").status_code == 503


def test_the_demo_blocks_the_password_change(client, demo_on, auth_headers):
    response = client.post(
        "/auth/change-password",
        json={"current_password": "password123", "new_password": "another-password"},
        headers=auth_headers,
    )

    assert response.status_code == 403


def test_the_password_change_still_works_outside_the_demo(client, auth_headers):
    response = client.post(
        "/auth/change-password",
        json={"current_password": "password123", "new_password": "another-password"},
        headers=auth_headers,
    )

    assert response.status_code == 204
