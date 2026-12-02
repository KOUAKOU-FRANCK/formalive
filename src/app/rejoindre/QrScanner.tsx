"use client";

import { useEffect, useRef, useState } from "react";
import { IconCamera, IconX } from "@/components/Icons";

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

/**
 * Lecture du QR code avec la caméra (API BarcodeDetector, Chrome / Android / Edge).
 * Ailleurs (ex. Safari iOS), on invite à utiliser l'appareil photo du téléphone :
 * le QR code contient un lien qui ouvre directement la session.
 */
export function QrScanner({ onResult, onClose }: { onResult: (t: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const onResultRef = useRef(onResult);
  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    const Ctor = (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;

    async function start() {
      if (!Ctor || !navigator.mediaDevices?.getUserMedia) {
        setMessage(
          "Votre navigateur ne lit pas les QR codes. Ouvrez l'appareil photo de votre téléphone et visez le QR code : la session s'ouvrira directement.",
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new Ctor({ formats: ["qr_code"] });
        const tick = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes[0]?.rawValue) {
              onResultRef.current(codes[0].rawValue);
              return;
            }
          } catch {
            /* image pas encore prête */
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        setMessage("Accès à la caméra refusé. Saisissez le code de la session à la place.");
      }
    }
    start();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4" role="dialog" aria-modal="true" aria-label="Scanner le QR code">
      <div className="card w-full max-w-sm overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="flex items-center gap-2 font-semibold">
            <IconCamera /> Scanner le QR code
          </span>
          <button onClick={onClose} className="rounded-lg p-1.5 hover:bg-canvas" aria-label="Fermer">
            <IconX size={18} />
          </button>
        </div>
        {message ? (
          <p className="p-6 text-center text-muted">{message}</p>
        ) : (
          <div className="relative aspect-square bg-black">
            <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
            <span className="pointer-events-none absolute inset-10 rounded-2xl border-4 border-white/80" />
          </div>
        )}
      </div>
    </div>
  );
}
