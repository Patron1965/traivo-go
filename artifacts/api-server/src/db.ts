import { pool as workspacePool } from "@workspace/db";

// Re-export pool for use in route handlers that need raw SQL
export const pool = workspacePool;

export async function sendPushNotification(
  driverId: string,
  title: string,
  body: string,
  data?: Record<string, any>,
): Promise<boolean> {
  try {
    const result = await pool.query(
      "SELECT expo_push_token FROM push_tokens WHERE driver_id = $1",
      [driverId],
    );
    if (result.rows.length === 0) {
      return false;
    }
    const token = result.rows[0].expo_push_token;

    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: token,
        sound: "default",
        title,
        body,
        data: data || {},
      }),
    });

    const responseData: any = await response.json();

    if (responseData?.data?.status === "error") {
      const details = responseData.data.details;
      if (
        details?.error === "DeviceNotRegistered" ||
        details?.error === "InvalidCredentials"
      ) {
        await pool.query("DELETE FROM push_tokens WHERE driver_id = $1", [
          driverId,
        ]);
        console.log(`Removed invalid push token for driver ${driverId}`);
      }
      return false;
    }

    return true;
  } catch (err: any) {
    console.error(
      `Push notification error for driver ${driverId}:`,
      err.message,
    );
    return false;
  }
}
