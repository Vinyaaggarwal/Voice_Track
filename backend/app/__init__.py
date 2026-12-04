import os
import socket

# Render is still starting `uvicorn app.main:app --port $8080`.
# That port flag does not match the port Render routes to. On Render only,
# bind the server to $PORT instead.
if os.environ.get("RENDER") == "true" and os.environ.get("PORT", "").isdigit():
    _render_port = int(os.environ["PORT"])
    _bind = socket.socket.bind

    def _bind_on_render_port(self, address):
        if (
            isinstance(address, tuple)
            and len(address) >= 2
            and isinstance(address[1], int)
            and address[1] not in (0, _render_port)
        ):
            address = (address[0], _render_port, *address[2:])
        return _bind(self, address)

    socket.socket.bind = _bind_on_render_port
