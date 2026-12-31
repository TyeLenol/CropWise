"""What every request passes through: a size limit, a request number for the logs, and an anonymous visitor mark."""
import hashlib
import logging
import os
import time
import uuid
from datetime import date

from fastapi.responses import JSONResponse

from backend import config, khaya

log = logging.getLogger('agronex.request')
# A ten-year plan is about 100 KB. Anything far above that is not a farm.
MAX_BODY_BYTES = 512 * 1024


def _visitor(scope, headers) -> str:
    """A one-way mark that changes every day, used only to share out voice requests."""
    address = (scope.get('client') or ('local',))[0]
    # Only a hosting provider's own header is believed; anyone can send one to a plain server.
    if os.getenv('VERCEL'):
        address = headers.get(b'x-vercel-forwarded-for', headers.get(b'x-real-ip', address.encode())).decode('latin-1').split(',')[0].strip()
    return hashlib.sha256(f'{date.today()}|{config.khaya_key()}|{address}'.encode()).hexdigest()[:24]


class TooLarge(Exception):
    pass


class RequestGuard:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            await self.app(scope, receive, send)
            return
        headers = dict(scope['headers'])
        request_id = uuid.uuid4().hex[:12]
        started, status, sent = time.monotonic(), 500, False
        refuse = JSONResponse({'detail': 'This is too much data to save at once.'}, status_code=413)

        async def send_marked(message):
            nonlocal status, sent
            if message['type'] == 'http.response.start':
                status, sent = message['status'], True
                message = {**message, 'headers': [*message.get('headers', []), (b'x-request-id', request_id.encode()),
                                                   (b'x-content-type-options', b'nosniff')]}
            await send(message)

        size, over = 0, False

        async def send_unless_over(message):
            if not over:
                await send_marked(message)

        async def receive_limited():
            nonlocal size, over
            message = await receive()
            size += len(message.get('body', b''))
            if size > MAX_BODY_BYTES:
                over = True
                raise TooLarge
            return message

        if scope['path'].startswith('/api/language/'):
            khaya.visitor.set(_visitor(scope, headers))
        try:
            length = headers.get(b'content-length', b'0')
            if length.isdigit() and int(length) > MAX_BODY_BYTES:
                await refuse(scope, receive, send_marked)
            else:
                await self.app(scope, receive_limited, send_unless_over)
                # FastAPI answers 400 when reading the body fails; the true reason is its size.
                if over and not sent:
                    await refuse(scope, receive, send_marked)
        except TooLarge:
            await refuse(scope, receive, send_marked)
        except Exception:
            # No coordinates or answers in the logs: only the address of the page asked for.
            log.exception('%s %s failed [%s]', scope['method'], scope['path'], request_id)
            if sent:
                raise
            await JSONResponse({'detail': f'Something went wrong on our side. Please try again. (Reference {request_id})'},
                               status_code=500)(scope, receive, send_marked)
        finally:
            if status >= 500 or scope['path'].startswith('/api/'):
                log.log(logging.WARNING if status >= 500 else logging.INFO, '%s %s %s %.0f ms [%s]',
                        scope['method'], scope['path'], status, (time.monotonic() - started) * 1000, request_id)
