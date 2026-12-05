# PinRoute BLR

PinRoute BLR is a Next.js app for finding the closest Bengaluru delivery pincode from a WhatsApp stock alert.

## Run locally

**Prerequisite:** Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build

```bash
npm run build
npm start
```

The UI is served from `/`. API endpoints are implemented as Next.js Pages Router handlers:

- `POST /api/optimize-pincodes`
- `GET /api/photon/search`
- `GET /api/photon/reverse`
- `GET /api/route`

Vercel detects the Next.js framework and deploys these routes with the application.

The delivery planner builds a driving-distance matrix for the origin and resolved pincodes, then visits the nearest
unvisited stop at each step and returns to the origin. This nearest-next route is a practical heuristic, not a guarantee
of the globally shortest possible tour. OSRM supplies driving distances and times; straight-line distance is used when
road routing is unavailable.
