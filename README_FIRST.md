# CropWise — Quick start on Linux

The `.bat` files are Windows-only. Use the Linux script instead:

```bash
git clone https://github.com/TyeLenol/CropWise.git
cd CropWise
./cropwise.sh setup
```

Then open **two terminals** in the project root.

```bash
# Terminal A — Python API
./cropwise.sh backend
```

```bash
# Terminal B — React/Vite frontend
./cropwise.sh frontend
```

Open **http://localhost:5173**. Yes, `cd web && npm run dev` is the equivalent manual frontend command.

To test the built React app through FastAPI alone, run `./cropwise.sh build`, then `./cropwise.sh backend`, and open **http://127.0.0.1:8000**.

Keys can be added **later** to private `.env`. `./cropwise.sh check` verifies presence; `./cropwise.sh test-khaya` makes actual quota-consuming requests. Never commit `.env`.

See [Linux setup](docs/LINUX_SETUP.md) and [Khaya configuration](docs/KHAYA_LANGUAGE_SETUP.md). Real NASA/market/Khaya credentials and agricultural translations require live verification; this is still a student prototype.
