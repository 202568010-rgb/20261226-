import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  X,
  RefreshCw,
  Check,
  RotateCcw,
  AlertCircle,
  Upload,
} from 'lucide-react';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
  onFallbackFilePick: () => void;
}

export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
  onFallbackFilePick,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isStarting, setIsStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const clearCapture = useCallback(() => {
    if (capturedUrl) {
      URL.revokeObjectURL(capturedUrl);
    }
    setCapturedUrl(null);
    setCapturedBlob(null);
  }, [capturedUrl]);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setErrorMessage(null);
      setIsStarting(true);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setIsStarting(false);
        setErrorMessage(
          '현재 브라우저에서 실시간 카메라를 지원하지 않습니다. 아래 버튼으로 기기 카메라를 실행하거나 파일을 선택해 주세요.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMessage(
            '카메라 권한이 거부되었습니다. 브라우저 주소창의 권한 설정에서 카메라를 허용하거나 기기 카메라 앱으로 촬영해 주세요.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMessage(
            '사용 가능한 카메라 장치를 찾을 수 없습니다. 아래 버튼으로 영수증 이미지 파일을 선택해 주세요.'
          );
        } else {
          setErrorMessage(
            '카메라를 시작할 수 없습니다. 다른 앱에서 카메라를 사용 중이 아닌지 확인 후 다시 시도해 주세요.'
          );
        }
      } finally {
        setIsStarting(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      clearCapture();
      return;
    }
    void startCamera(facingMode);
    return () => {
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, facingMode]);

  useEffect(() => {
    return () => {
      stopStream();
      if (capturedUrl) {
        URL.revokeObjectURL(capturedUrl);
      }
    };
  }, [stopStream, capturedUrl]);

  if (!open) return null;

  function handleTakePhoto() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        setCapturedBlob(blob);
        setCapturedUrl(url);
        stopStream();
      },
      'image/jpeg',
      0.92
    );
  }

  function handleRetake() {
    clearCapture();
    void startCamera(facingMode);
  }

  function handleSwitchCamera() {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  }

  function handleUsePhoto() {
    if (!capturedBlob) return;
    const now = new Date();
    const stamp = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
      '_',
      String(now.getHours()).padStart(2, '0'),
      String(now.getMinutes()).padStart(2, '0'),
      String(now.getSeconds()).padStart(2, '0'),
    ].join('');
    const file = new File([capturedBlob], `receipt_cam_${stamp}.jpg`, {
      type: 'image/jpeg',
      lastModified: now.getTime(),
    });
    clearCapture();
    stopStream();
    onCapture(file);
    onClose();
  }

  function handleClose() {
    clearCapture();
    stopStream();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="영수증 사진 촬영"
    >
      <div className="w-full max-w-[540px] bg-white border border-[#E5E7EB] rounded-lg overflow-hidden shadow-[0_20px_48px_rgba(17,24,39,0.22)] animate-fade-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#2563EB]" />
            <h2 className="text-[16px] font-bold text-[#111827]">영수증 사진 촬영</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#111827] flex items-center justify-center transition-colors"
            aria-label="카메라 닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Viewport */}
        <div className="relative bg-[#0F172A] aspect-[4/3] sm:aspect-[4/3] w-full flex items-center justify-center overflow-hidden">
          {errorMessage ? (
            <div className="px-6 py-8 text-center max-w-sm">
              <div className="w-11 h-11 rounded-full bg-rose-500/15 text-rose-400 flex items-center justify-center mx-auto mb-3">
                <AlertCircle className="w-5 h-5" />
              </div>
              <p className="text-[13.5px] text-white/90 leading-relaxed">{errorMessage}</p>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onFallbackFilePick();
                }}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>기기 카메라 / 파일 열기</span>
              </button>
            </div>
          ) : capturedUrl ? (
            <img
              src={capturedUrl}
              alt="촬영된 영수증 미리보기"
              className="w-full h-full object-contain bg-[#0F172A]"
            />
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />
              {/* Receipt framing guide */}
              {!isStarting && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                  <div className="relative w-[62%] max-w-[240px] h-[86%] border border-white/40 rounded-md">
                    <span className="absolute -top-[2px] -left-[2px] w-5 h-5 border-t-[3px] border-l-[3px] border-white rounded-tl-md" />
                    <span className="absolute -top-[2px] -right-[2px] w-5 h-5 border-t-[3px] border-r-[3px] border-white rounded-tr-md" />
                    <span className="absolute -bottom-[2px] -left-[2px] w-5 h-5 border-b-[3px] border-l-[3px] border-white rounded-bl-md" />
                    <span className="absolute -bottom-[2px] -right-[2px] w-5 h-5 border-b-[3px] border-r-[3px] border-white rounded-br-md" />
                  </div>
                </div>
              )}
              {isStarting && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#0F172A]/80">
                  <p className="text-[13px] text-white/80">카메라를 준비하는 중입니다...</p>
                </div>
              )}
            </>
          )}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-4 bg-white border-t border-[#E5E7EB]">
          {capturedUrl ? (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleRetake}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-[#E5E7EB] bg-white text-[13.5px] font-semibold text-[#374151] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>다시 찍기</span>
              </button>
              <button
                type="button"
                onClick={handleUsePhoto}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13.5px] font-semibold transition-colors whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                <span>이 사진 사용하기</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleSwitchCamera}
                disabled={Boolean(errorMessage) || isStarting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] bg-white text-[13px] font-medium text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                <span>카메라 전환</span>
              </button>

              <button
                type="button"
                onClick={handleTakePhoto}
                disabled={Boolean(errorMessage) || isStarting}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-blue-300 text-white text-[13.5px] font-semibold transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                <span>촬영하기</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="px-3.5 py-2.5 rounded-lg text-[13px] font-medium text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] transition-colors whitespace-nowrap"
              >
                취소
              </button>
            </div>
          )}
          <p className="text-[11.5px] text-[#6B7280] text-center mt-2.5">
            영수증의 가맹점명, 결제일, 합계 금액이 밝고 선명하게 보이도록 촬영하면 AI 인식률이 높아집니다.
          </p>
        </div>
      </div>
    </div>
  );
}
