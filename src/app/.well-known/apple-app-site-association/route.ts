/**
 * Apple App Site Association: erlaubt der iOS-App (Team 9Q2D3H58Y6, de.vyronshop.ai1), Passkeys/Face ID
 * für a-i-1.de zu nutzen (webcredentials). Universal Links folgen später. Muss als JSON ohne Weiterleitung kommen.
 */
export const dynamic = "force-static";

const APP_ID = "9Q2D3H58Y6.de.vyronshop.ai1";

export function GET() {
  return Response.json(
    { webcredentials: { apps: [APP_ID] }, applinks: { details: [] } },
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
