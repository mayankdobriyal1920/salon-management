import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "SalonStudio — Salon Management Software for Modern Salons";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "linear-gradient(135deg, #F5F2FE 0%, #FFFFFF 60%)",
          color: "#182033",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            fontSize: 28,
            fontWeight: 700,
            color: "#7652BE",
            marginBottom: 28,
          }}
        >
          SalonStudio
        </div>
        <div
          style={{
            fontSize: 72,
            fontWeight: 800,
            lineHeight: 1.1,
            letterSpacing: "-0.03em",
            maxWidth: 950,
          }}
        >
          Run your salon smarter with SalonStudio
        </div>
        <div style={{ fontSize: 28, color: "#596579", marginTop: 28 }}>
          Appointments · GST Billing · Customers · Staff · Inventory · Reports
        </div>
        <div style={{ fontSize: 24, color: "#7652BE", marginTop: 44 }}>
          Start free for 1 month with all features unlocked
        </div>
      </div>
    ),
    { ...size }
  );
}
