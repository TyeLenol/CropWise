import sys
import os
from pathlib import Path

# Locate project root containing backend and data
current = Path(__file__).resolve().parent
for cand in [current.parent, current, Path.cwd(), Path('/var/task'), Path('/var/task/api')]:
    if (cand / "backend").is_dir():
        if str(cand) not in sys.path:
            sys.path.insert(0, str(cand))
        break

try:
    from backend.main import app
except Exception as e:
    import traceback
    from fastapi import FastAPI
    from fastapi.responses import JSONResponse

    app = FastAPI(title="Agronex API - Startup Diagnostic")
    err_trace = traceback.format_exc()
    print("FATAL ERROR IMPORTING BACKEND.MAIN:", err_trace, file=sys.stderr)

    @app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"])
    def fallback(path: str):
        return JSONResponse(
            status_code=500,
            content={
                "error": "FastAPI backend startup failed",
                "detail": str(e),
                "traceback": err_trace,
                "sys_path": sys.path,
                "cwd": os.getcwd(),
            }
        )
