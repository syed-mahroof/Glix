import logging
import re
from uuid import uuid4

logger = logging.getLogger(__name__)

RATE_LIMIT_SOURCE = "X-Glix-Rate-Limit-Source"
REQUEST_ID = "X-Glix-Request-Id"


def _safe_header(value):
    return value if value and re.fullmatch(r"[A-Za-z0-9_.:-]{1,128}", value) else None


def log_rate_limit(get_response):
    def middleware(request):
        response = get_response(request)
        if response.status_code == 429:
            render_id = _safe_header(request.headers.get("Rndr-Id"))
            request_id = render_id or uuid4().hex
            response[REQUEST_ID] = request_id
            source = response.get(RATE_LIMIT_SOURCE, "glix")
            response[RATE_LIMIT_SOURCE] = source
            route = request.resolver_match.view_name if request.resolver_match else "unresolved"
            logger.warning(
                "http_429 source=%s method=%s route=%s request_id=%s render_id=%s retry_after=%s",
                source, request.method, route, request_id, render_id or "-",
                _safe_header(response.get("Retry-After")) or "-",
            )
        return response

    return middleware
