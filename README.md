# Coworking Space Management App (MVP)

This is a small working MVP to manage a coworking office with **2 locations**, **companies**, and their **employees**, including:

- Role-based users: **Coworking Space Team**, **Company Admin**, **Employee**
- Meeting-room booking with **conflict prevention** (no overlaps per room)
- Per-company **dedicated hours** per location (stored as a minutes ledger; booking debits, cancel refunds)

## Run locally

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# create tables + seed demo data
python3 -m coworking_app.seed

# start server
python3 -m uvicorn coworking_app.main:app --reload
```

Open `http://127.0.0.1:8000/login`.

## Demo logins

- Coworking Team: `team@coworking.local` / `teampass`
- Acme Admin: `admin@acme.local` / `acmepass`
- Acme Employee: `employee@acme.local` / `emppass`
- Globex Admin: `admin@globex.local` / `globexpass`
