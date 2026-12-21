
# ============================================================
# 1. IMPORTS
# ============================================================

import threading

import webview

from werkzeug.serving import make_server

from app import app, init_db


# ============================================================
# 2. SERVER CONFIGURATION
# ============================================================

HOST = "127.0.0.1"
PORT = 5000

SERVER_START_TIMEOUT = 10


# ============================================================
# 3. FLASK SERVER THREAD
# ============================================================

class FlaskServer(threading.Thread):

    def __init__(self):
        super().__init__(daemon=True)

        # Create Flask WSGI server
        self.server = make_server(
            HOST,
            PORT,
            app
        )

        # Event used to signal server startup
        self.ready = threading.Event()

    def run(self):
        # Notify that the server thread has started
        self.ready.set()

        # Start handling HTTP requests
        self.server.serve_forever()

    def start_server(self):
        # Start server thread
        self.start()

        # Wait until the server thread is ready
        if not self.ready.wait(timeout=SERVER_START_TIMEOUT):
            raise TimeoutError("Flask server startup timed out")

    def stop_server(self):
        # Stop Flask server
        self.server.shutdown()

        # Wait for server thread to finish
        self.join(timeout=5)


# ============================================================
# 4. APPLICATION ENTRY POINT
# ============================================================

def main():

    # Initialize database
    init_db()

    server = None

    try:
        # Create Flask server
        server = FlaskServer()

        # Start Flask server and wait for readiness
        server.start_server()

        # Create Desktop Window
        webview.create_window(
            title="PostureCare Desktop",
            url=f"http://{HOST}:{PORT}",
            width=1280,
            height=800,
            min_size=(1000, 650)
        )

        # Start Desktop Application
        webview.start()

    finally:
        # Shutdown Flask server when window closes
        if server is not None and server.is_alive():
            server.stop_server()


# ============================================================
# 5. APPLICATION ENTRY POINT
# ============================================================

if __name__ == "__main__":
    main()
