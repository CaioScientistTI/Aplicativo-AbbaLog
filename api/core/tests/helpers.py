from __future__ import annotations

from django.test import override_settings

VALID_PNG_DATA_URL = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
)
BOOTSTRAP_TEST_SECRET = "ABBA-TEST-BOOTSTRAP-SECRET-2026"


def auth_headers(token: str) -> dict[str, str]:
    return {"HTTP_AUTHORIZATION": f"Bearer {token}"}


def bootstrap_test_gestor(client, name: str = "Gestor Teste", pin: str = "1234") -> tuple[dict, str]:
    with override_settings(GESTOR_BOOTSTRAP_CODE=BOOTSTRAP_TEST_SECRET):
        res = client.post(
            "/api/v1/auth/bootstrap-gestor/",
            {
                "name": name,
                "pin": pin,
                "bootstrap_code": BOOTSTRAP_TEST_SECRET,
            },
            content_type="application/json",
        )
    assert res.status_code == 201, f"Falha bootstrap gestor: {res.status_code} {res.content}"
    data = res.json()
    return data["employee"], data["token"]


def register_approve_and_login_employee(
    client,
    gestor_token: str,
    name: str = "Motorista Teste",
    role: str = "MOTORISTA",
    pin: str = "4321",
) -> tuple[dict, str]:
    reg = client.post(
        "/api/v1/auth/register/",
        {"name": name, "role": role, "pin": pin},
        content_type="application/json",
    )
    assert reg.status_code == 201, reg.content
    emp_id = reg.json()["employee"]["id"]

    app_res = client.patch(
        f"/api/v1/employees/{emp_id}/",
        {"approval_status": "APROVADO"},
        content_type="application/json",
        **auth_headers(gestor_token),
    )
    assert app_res.status_code == 200, app_res.content

    login = client.post(
        "/api/v1/auth/login/",
        {"name": name, "pin": pin},
        content_type="application/json",
    )
    assert login.status_code == 200, login.content
    data = login.json()
    return data["employee"], data["token"]
