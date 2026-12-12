"""Uniform error envelope: {"error": {"code", "message", "request_id", ["details"]}}."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.orm.exc import StaleDataError
from starlette.exceptions import HTTPException as StarletteHTTPException

_DEFAULT_CODES = {
    400: "bad_request",
    401: "unauthorized",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    422: "validation_error",
    429: "rate_limited",
}


class ApiError(Exception):
    def __init__(self, status: int, message: str, code: str | None = None):
        self.status = status
        self.message = message
        self.code = code or _DEFAULT_CODES.get(status, "error")


def bad_request(message: str, code: str = "bad_request") -> ApiError:
    return ApiError(400, message, code)


def forbidden(message: str = "You do not have permission for this action.") -> ApiError:
    return ApiError(403, message)


def not_found(what: str = "Resource") -> ApiError:
    return ApiError(404, f"{what} not found.")


def conflict(message: str, code: str = "conflict") -> ApiError:
    return ApiError(409, message, code)


def _envelope(request: Request, status: int, code: str, message: str, details=None) -> JSONResponse:
    body = {"error": {"code": code, "message": message, "request_id": getattr(request.state, "request_id", None)}}
    if details is not None:
        body["error"]["details"] = details
    return JSONResponse(status_code=status, content=body)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(request: Request, exc: ApiError):
        return _envelope(request, exc.status, exc.code, exc.message)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(request: Request, exc: StarletteHTTPException):
        return _envelope(request, exc.status_code, _DEFAULT_CODES.get(exc.status_code, "error"), str(exc.detail))

    @app.exception_handler(RequestValidationError)
    async def _validation(request: Request, exc: RequestValidationError):
        details = [{"loc": [str(p) for p in e.get("loc", [])], "message": e.get("msg", "")} for e in exc.errors()]
        return _envelope(request, 422, "validation_error", "Request validation failed.", details)

    @app.exception_handler(StaleDataError)
    async def _stale(request: Request, exc: StaleDataError):
        return _envelope(request, 409, "conflict", "This record was changed by someone else. Reload and retry.")
