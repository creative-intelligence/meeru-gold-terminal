import os
import uvicorn
from backend.app.main import app as fastapi_app

try:
    import gradio as gr

    with gr.Blocks(title="Meeru Gold Terminal") as _health_demo:
        gr.Markdown("# MEERU GOLD TERMINAL API")

    app = gr.mount_gradio_app(fastapi_app, _health_demo, path="/gradio")
    # Place Gradio mount before SPA /{full_path:path} fallback
    fastapi_app.router.routes.insert(0, fastapi_app.router.routes.pop())
except ImportError:
    app = fastapi_app

if __name__ == "__main__":
    port = int(os.environ.get("PORT", os.environ.get("GRADIO_SERVER_PORT", 7860)))
    uvicorn.run(app, host="0.0.0.0", port=port)
