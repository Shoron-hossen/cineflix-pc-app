import { useState, useEffect, useRef } from "react";
import { TelegramIcon, CloseIcon } from "./Icons";

export const TELEGRAM_CHANNEL_URL = "https://t.me/cinehubbbbb";

export const openTelegramLink = () => {
  if (window.electron?.openExternal) {
    window.electron.openExternal(TELEGRAM_CHANNEL_URL);
  } else {
    window.open(TELEGRAM_CHANNEL_URL, "_blank");
  }
};

export default function TelegramPopup({ onClose }) {
  const [closing, setClosing] = useState(false);
  const [progress, setProgress] = useState(100);
  const startTimeRef = useRef(Date.now());
  const timerDuration = 6000; // 6 seconds

  const handleClose = () => {
    setClosing(true);
    setTimeout(() => {
      onClose();
    }, 200);
  };

  const handleJoin = () => {
    openTelegramLink();
    handleClose();
  };

  useEffect(() => {
    const startTime = Date.now();
    startTimeRef.current = startTime;

    const interval = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const remainingPct = Math.max(0, 100 - (elapsed / timerDuration) * 100);
      setProgress(remainingPct);

      if (elapsed >= timerDuration) {
        clearInterval(interval);
        handleClose();
      }
    }, 30);

    return () => clearInterval(interval);
  }, []);

  return (
    <div
      style={{
        position: "fixed",
        bottom: 28,
        right: 28,
        zIndex: 99999,
        width: 420,
        maxWidth: "calc(100vw - 48px)",
        background: "rgba(16, 17, 22, 0.97)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderRadius: 16,
        border: "1px solid rgba(229, 9, 20, 0.45)",
        boxShadow: "0 20px 48px rgba(0, 0, 0, 0.85), 0 0 30px rgba(229, 9, 20, 0.2)",
        overflow: "hidden",
        transition: "opacity 0.2s ease, transform 0.2s ease",
        opacity: closing ? 0 : 1,
        transform: closing ? "translateY(12px) scale(0.97)" : "translateY(0) scale(1)",
        animation: "telegramPopupIn 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      <style>{`
        @keyframes telegramPopupIn {
          from {
            opacity: 0;
            transform: translateY(20px) scale(0.95);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>

      {/* Top Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "18px 20px 12px 20px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: "50%",
              background: "linear-gradient(135deg, #e50914 0%, #b20710 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              boxShadow: "0 4px 14px rgba(229, 9, 20, 0.45)",
            }}
          >
            <TelegramIcon size={19} style={{ color: "#ffffff" }} />
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#ffffff", lineHeight: 1.25 }}>
              Join Our Telegram
            </div>
            <div style={{ fontSize: 12, color: "rgba(255, 255, 255, 0.7)", fontWeight: 500, marginTop: 2 }}>
              Official Community &amp; Mobile App
            </div>
          </div>
        </div>

        {/* Manual Quit / Close button */}
        <button
          onClick={handleClose}
          aria-label="Close"
          style={{
            background: "rgba(255, 255, 255, 0.06)",
            border: "none",
            color: "rgba(255, 255, 255, 0.75)",
            cursor: "pointer",
            width: 30,
            height: 30,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 8,
            transition: "all 0.15s ease",
            padding: 0,
            flexShrink: 0,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = "#ffffff";
            e.currentTarget.style.background = "rgba(255, 255, 255, 0.15)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = "rgba(255, 255, 255, 0.75)";
            e.currentTarget.style.background = "rgba(255, 255, 255, 0.06)";
          }}
        >
          <div style={{ width: 15, height: 15, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <CloseIcon />
          </div>
        </button>
      </div>

      {/* Content description */}
      <div style={{ padding: "0 20px 18px 20px" }}>
        <p
          style={{
            margin: "0 0 14px 0",
            fontSize: 13.5,
            lineHeight: 1.5,
            color: "rgba(255, 255, 255, 0.88)",
          }}
        >
          Join our Telegram channel to download our <strong style={{ color: "#ffffff", fontWeight: 700 }}>Mobile App</strong>, access our <strong style={{ color: "#ffffff", fontWeight: 700 }}>Website</strong>, and get the latest releases!
        </p>

        {/* Feature Badges */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 8,
            marginBottom: 16,
          }}
        >
          <span
            style={{
              fontSize: 12,
              background: "rgba(229, 9, 20, 0.16)",
              color: "#ffffff",
              border: "1px solid rgba(229, 9, 20, 0.4)",
              padding: "6px 8px",
              borderRadius: 8,
              fontWeight: 600,
              textAlign: "center",
              whiteSpace: "nowrap",
            }}
          >
            📱 Mobile App
          </span>
          <span
            style={{
              fontSize: 12,
              background: "rgba(229, 9, 20, 0.16)",
              color: "#ffffff",
              border: "1px solid rgba(229, 9, 20, 0.4)",
              padding: "6px 8px",
              borderRadius: 8,
              fontWeight: 600,
              textAlign: "center",
              whiteSpace: "nowrap",
            }}
          >
            🌐 Our Website
          </span>
          <span
            style={{
              fontSize: 12,
              background: "rgba(229, 9, 20, 0.16)",
              color: "#ffffff",
              border: "1px solid rgba(229, 9, 20, 0.4)",
              padding: "6px 8px",
              borderRadius: 8,
              fontWeight: 600,
              textAlign: "center",
              whiteSpace: "nowrap",
            }}
          >
            ⚡ Fast Updates
          </span>
        </div>

        {/* Join Button */}
        <button
          onClick={handleJoin}
          style={{
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 9,
            padding: "12px 18px",
            borderRadius: 10,
            background: "linear-gradient(135deg, #e50914 0%, #b20710 100%)",
            color: "#ffffff",
            fontSize: 14,
            fontWeight: 700,
            border: "none",
            cursor: "pointer",
            boxShadow: "0 4px 16px rgba(229, 9, 20, 0.4)",
            transition: "transform 0.15s ease, filter 0.15s ease",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.filter = "brightness(1.12)";
            e.currentTarget.style.transform = "translateY(-1px)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.filter = "none";
            e.currentTarget.style.transform = "translateY(0)";
          }}
        >
          <TelegramIcon size={16} style={{ color: "#ffffff" }} />
          Join Telegram Channel
        </button>
      </div>

      {/* 6-Second Auto-dismiss Progress Bar */}
      <div
        style={{
          width: "100%",
          height: 3,
          background: "rgba(255, 255, 255, 0.08)",
          position: "relative",
        }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: "100%",
            background: "linear-gradient(90deg, #e50914, #ff4d58)",
            transition: "width 30ms linear",
          }}
        />
      </div>
    </div>
  );
}
