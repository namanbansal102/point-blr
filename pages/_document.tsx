import {Head, Html, Main, NextScript} from 'next/document';

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <title>PinRoute BLR — Bengaluru Pincode Route Optimizer</title>
        <meta
          name="description"
          content="Bengaluru pincode geocoder and shortest-distance last-mile delivery route optimizer powered by Photon and OSRM."
        />
        <meta property="og:title" content="PinRoute BLR — Bengaluru Pincode Route Optimizer" />
        <meta
          property="og:description"
          content="Bengaluru pincode geocoder and shortest-distance last-mile delivery route optimizer powered by Photon and OSRM."
        />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </Head>
      <body className="bg-slate-50 text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-900">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
