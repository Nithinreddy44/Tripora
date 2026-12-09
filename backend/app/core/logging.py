import logging
import re

import structlog

SENSITIVE_PATTERNS = [
    (re.compile(r"(Bearer\s+)[A-Za-z0-9\-_\.]+", re.IGNORECASE), r"\1[REDACTED]"),
    (re.compile(r"(api[_-]?key|password|secret|token)=([^&\s]+)", re.IGNORECASE), r"\1=[REDACTED]"),
]


def redact_secrets(_, __, event_dict):
    for key, value in list(event_dict.items()):
        if any(s in key.lower() for s in ("password", "secret", "token", "api_key", "authorization")):
            event_dict[key] = "[REDACTED]"
        elif isinstance(value, str):
            redacted = value
            for pattern, repl in SENSITIVE_PATTERNS:
                redacted = pattern.sub(repl, redacted)
            event_dict[key] = redacted
    return event_dict


def configure_logging(log_level: str = "INFO") -> None:
    logging.basicConfig(
        format="%(message)s",
        level=getattr(logging, log_level.upper(), logging.INFO),
    )
    structlog.configure(
        processors=[
            structlog.stdlib.add_log_level,
            structlog.processors.TimeStamper(fmt="iso", utc=True),
            redact_secrets,
            structlog.processors.JSONRenderer(),
        ],
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        cache_logger_on_first_use=True,
    )
