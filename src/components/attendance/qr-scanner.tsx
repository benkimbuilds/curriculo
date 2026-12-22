"use client";

import jsQR from "jsqr";
import { Camera, CheckCircle2, QrCode, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

export function AttendanceQrScanner() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [scanning, setScanning] = useState(false);
  const [cameraSupported, setCameraSupported] = useState(true);
  const [manualValue, setManualValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function stopCamera() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setScanning(false);
  }

  useEffect(() => {
    return () => stopCamera();
  }, []);

  async function submitToken(rawToken: string) {
    const trimmed = rawToken.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/asistencia/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: trimmed }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        alreadyCheckedIn?: boolean;
        error?: string;
      };

      if (!response.ok || !data.ok) {
        setError(data.error ?? "No se pudo validar el código QR.");
        return;
      }

      stopCamera();
      setSuccessMessage(
        data.alreadyCheckedIn
          ? "Tu asistencia de hoy ya estaba registrada."
          : "¡Asistencia registrada con éxito!",
      );
      setManualValue("");
      router.refresh();
    } catch {
      setError("Ocurrió un error de conexión al registrar tu asistencia.");
    } finally {
      setSubmitting(false);
    }
  }

  async function startCamera() {
    setError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraSupported(false);
      setError(
        "No pudimos abrir la cámara en este navegador. Escanea el QR con la cámara normal de tu celular o pega el enlace abajo.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);

      const DetectorCtor = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
        .BarcodeDetector;
      const detector = DetectorCtor ? new DetectorCtor({ formats: ["qr_code"] }) : null;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });

      const detectQrFromVideo = async (video: HTMLVideoElement): Promise<string | null> => {
        if (detector) {
          try {
            const codes = await detector.detect(video);
            if (codes[0]?.rawValue) return codes[0].rawValue;
          } catch {
            // Fall through to jsQR
          }
        }
        if (ctx && video.videoWidth > 0 && video.videoHeight > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "dontInvert",
          });
          if (decoded?.data) return decoded.data;
        }
        return null;
      };

      const attachAndScan = () => {
        const video = videoRef.current;
        if (!video) {
          rafRef.current = requestAnimationFrame(attachAndScan);
          return;
        }
        if (video.srcObject !== stream) {
          video.srcObject = stream;
          void video.play();
        }

        const tick = async () => {
          if (!streamRef.current || !videoRef.current) return;
          if (videoRef.current.readyState >= 2) {
            const raw = await detectQrFromVideo(videoRef.current);
            if (raw) {
              stopCamera();
              await submitToken(raw);
              return;
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(attachAndScan);
    } catch {
      setError("No pudimos acceder a la cámara. Revisa los permisos o pega el enlace abajo.");
      stopCamera();
    }
  }

  return (
    <div className="attendance-scanner">
      {successMessage ? (
        <div className="attendance-scanner__status attendance-scanner__status--ok" role="status">
          <CheckCircle2 size={20} />
          <span>{successMessage}</span>
        </div>
      ) : null}

      {error ? (
        <div className="attendance-scanner__status attendance-scanner__status--err" role="alert">
          <span>{error}</span>
        </div>
      ) : null}

      {scanning ? (
        <div className="attendance-scanner__camera">
          <video autoPlay muted playsInline ref={videoRef} />
          <button
            className="button button--secondary attendance-scanner__stop"
            onClick={stopCamera}
            type="button"
          >
            <X size={16} />
            Cerrar cámara
          </button>
        </div>
      ) : (
        <button
          className="button button--primary"
          disabled={!cameraSupported || submitting}
          onClick={startCamera}
          type="button"
        >
          <Camera size={17} />
          Abrir cámara para escanear QR
        </button>
      )}

      <form
        className="attendance-scanner__manual"
        onSubmit={(event) => {
          event.preventDefault();
          void submitToken(manualValue);
        }}
      >
        <label htmlFor="attendance-token-input">¿Tienes el enlace o código del día?</label>
        <div className="attendance-scanner__manual-row">
          <input
            autoComplete="off"
            id="attendance-token-input"
            onChange={(event) => setManualValue(event.target.value)}
            placeholder="Pega aquí el enlace o código QR…"
            type="text"
            value={manualValue}
          />
          <button
            className="button button--secondary"
            disabled={submitting || !manualValue.trim()}
            type="submit"
          >
            <QrCode size={16} />
            {submitting ? "Registrando…" : "Registrar"}
          </button>
        </div>
      </form>
    </div>
  );
}
