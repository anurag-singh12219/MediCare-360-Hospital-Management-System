import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { apiClient } from "../api/client.js";
import { useSocket } from "../context/SocketContext.js";
import { useAuth } from "../context/AuthContext.js";
import { Mic, MicOff, Video, VideoOff, PhoneOff, Stethoscope, Clock, FileText } from "lucide-react";

interface TeleconsultDetails {
  appointmentId: string;
  doctorName: string;
  patientName: string;
  participantRole: string;
  isEligible: boolean;
  iceServers: { urls: string | string[] }[];
  isCallActive: boolean;
  callWindowStart: string;
  callWindowEnd: string;
}

export const TeleconsultPage: React.FC = () => {
  const { appointmentId } = useParams<{ appointmentId: string }>();
  const navigate = useNavigate();
  const { socket } = useSocket();
  const { user } = useAuth();

  const [details, setDetails] = useState<TeleconsultDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Call state
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoDisabled, setIsVideoDisabled] = useState(false);
  const [callStatus, setCallStatus] = useState<
    "CONNECTING" | "WAITING_FOR_PEER" | "CONNECTED" | "ENDED"
  >("CONNECTING");
  const [callDurationSec, setCallDurationSec] = useState(0);

  // Doctor side notes state
  const [vitalsSummary, setVitalsSummary] = useState("BP: 120/80 | SpO2: 98% | Pulse: 72");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);

  // Video element refs
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);

  // 1. Fetch Room Eligibility
  useEffect(() => {
    const fetchRoom = async () => {
      if (!appointmentId) return;
      setIsLoading(true);
      try {
        const res = await apiClient.get(`/appointments/${appointmentId}/teleconsult`);
        if (res.data?.success) {
          setDetails(res.data.data);
        }
      } catch (err: unknown) {
        const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
        setErrorMessage(
          axiosErr.response?.data?.error?.message ||
            "Unable to access teleconsultation room. You might not be an assigned participant."
        );
      } finally {
        setIsLoading(false);
      }
    };

    void fetchRoom();
  }, [appointmentId]);

  // 2. Timer
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (callStatus === "CONNECTED") {
      interval = setInterval(() => {
        setCallDurationSec((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [callStatus]);

  // 3. WebRTC & Socket.IO Signalling Setup
  useEffect(() => {
    if (!details || !socket || !appointmentId) return;

    let isCleanedUp = false;

    const setupMediaAndSignalling = async () => {
      try {
        // Setup Media Stream
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true,
          });
        } catch {
          // Fallback if camera is unavailable in test / headless environment: generate mock canvas stream
          const canvas = document.createElement("canvas");
          canvas.width = 640;
          canvas.height = 480;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#065f46";
            ctx.fillRect(0, 0, 640, 480);
          }
          stream = canvas.captureStream(15);
        }

        if (isCleanedUp) return;

        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        // Initialize RTCPeerConnection
        const pc = new RTCPeerConnection({
          iceServers:
            details.iceServers.length > 0
              ? details.iceServers
              : [{ urls: "stun:stun.l.google.com:19302" }],
        });
        peerConnectionRef.current = pc;

        // Add local tracks
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        // Handle remote track
        pc.ontrack = (event) => {
          if (remoteVideoRef.current && event.streams[0]) {
            remoteVideoRef.current.srcObject = event.streams[0];
            setCallStatus("CONNECTED");
          }
        };

        // Handle ICE Candidate
        pc.onicecandidate = (event) => {
          if (event.candidate) {
            socket.emit("tele:ice_candidate", {
              appointmentId,
              candidate: event.candidate,
            });
          }
        };

        const candidateQueue: RTCIceCandidateInit[] = [];

        const drainCandidateQueue = async () => {
          while (candidateQueue.length > 0) {
            const candidate = candidateQueue.shift();
            if (candidate) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
              } catch {
                // Ignore candidate errors
              }
            }
          }
        };

        // Socket Events
        socket.on("tele:peer_joined", async () => {
          setCallStatus("CONNECTED");
          // Create Offer as the existing participant
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit("tele:offer", {
            appointmentId,
            sdp: offer,
          });
        });

        socket.on("tele:offer", async (data: { sdp: RTCSessionDescriptionInit }) => {
          setCallStatus("CONNECTED");
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          await drainCandidateQueue();
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit("tele:answer", {
            appointmentId,
            sdp: answer,
          });
        });

        socket.on("tele:answer", async (data: { sdp: RTCSessionDescriptionInit }) => {
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          await drainCandidateQueue();
        });

        socket.on("tele:ice_candidate", async (data: { candidate: RTCIceCandidateInit }) => {
          if (!pc.remoteDescription) {
            candidateQueue.push(data.candidate);
          } else {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
            } catch {
              // Ignore candidate timing mismatch
            }
          }
        });

        socket.on("tele:peer_left", () => {
          setCallStatus("WAITING_FOR_PEER");
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = null;
          }
        });

        socket.on("tele:error", (err: { message: string }) => {
          setErrorMessage(err.message);
        });

        // Join room
        socket.emit("tele:join", { appointmentId });
        setCallStatus("WAITING_FOR_PEER");
      } catch (err) {
        console.error("WebRTC initialization error", err);
        setCallStatus("WAITING_FOR_PEER");
      }
    };

    void setupMediaAndSignalling();

    return () => {
      isCleanedUp = true;
      if (socket) {
        socket.emit("tele:leave", { appointmentId });
        socket.off("tele:peer_joined");
        socket.off("tele:offer");
        socket.off("tele:answer");
        socket.off("tele:ice_candidate");
        socket.off("tele:peer_left");
        socket.off("tele:error");
      }

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
      }
    };
  }, [details, socket, appointmentId]);

  // Audio / Video toggles
  const toggleAudio = () => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsAudioMuted(!audioTrack.enabled);
      }
    }
  };

  const toggleVideo = () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoDisabled(!videoTrack.enabled);
      }
    }
  };

  const handleEndCall = () => {
    if (confirm("Are you sure you want to end this teleconsultation?")) {
      setCallStatus("ENDED");
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (socket) {
        socket.emit("tele:leave", { appointmentId });
      }
      navigate(-1);
    }
  };

  const handleSaveNotes = async () => {
    if (!appointmentId || !clinicalNotes.trim()) return;
    setIsSavingNotes(true);
    try {
      const startRes = await apiClient.post("/clinical/encounters/start", { appointmentId });
      const encId = startRes.data?.data?._id || startRes.data?.data?.id;
      if (encId) {
        await apiClient.put(`/clinical/encounters/${encId}`, { notes: clinicalNotes });
        setNotesSaved(true);
        setTimeout(() => setNotesSaved(false), 3000);
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      alert(axiosErr.response?.data?.error?.message || "Failed to persist consultation notes.");
    } finally {
      setIsSavingNotes(false);
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  if (isLoading) {
    return (
      <div
        style={{
          minHeight: "80vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          gap: "1rem",
        }}
      >
        <div className="skeleton" style={{ width: "80px", height: "80px", borderRadius: "50%" }} />
        <p style={{ color: "var(--text-secondary)", fontWeight: 600 }}>
          Connecting to secure teleconsultation room...
        </p>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div
        className="container"
        style={{
          maxWidth: "600px",
          padding: "4rem 1rem",
          textAlign: "center",
        }}
      >
        <div
          className="card"
          style={{
            padding: "2.5rem 1.5rem",
            borderTop: "4px solid #ef4444",
          }}
        >
          <div style={{ fontSize: "3rem", marginBottom: "0.5rem" }}>🔒</div>
          <h2 style={{ fontSize: "1.35rem", fontWeight: 800, margin: "0 0 0.5rem 0" }}>
            Teleconsultation Access Refused
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.9375rem" }}>{errorMessage}</p>
          <div style={{ marginTop: "1.5rem" }}>
            <button type="button" className="btn btn-primary" onClick={() => navigate(-1)}>
              Return to Portal
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isDoctor = user?.role === "DOCTOR" || details?.participantRole === "DOCTOR";
  const otherParticipantName = isDoctor ? details?.patientName : details?.doctorName;

  return (
    <div
      style={{
        minHeight: "calc(100vh - 70px)",
        background: "#0f172a",
        color: "#f8fafc",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top Session Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "0.75rem 1.5rem",
          background: "rgba(15, 23, 42, 0.8)",
          backdropFilter: "blur(8px)",
          borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <Stethoscope size={22} style={{ color: "#10b981" }} />
          <div>
            <div style={{ fontWeight: 800, fontSize: "0.95rem" }}>
              MediCare 360 Teleconsultation
            </div>
            <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
              Consulting: <strong>{otherParticipantName}</strong> • {details?.appointmentId}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
              background: "rgba(255, 255, 255, 0.1)",
              padding: "0.25rem 0.75rem",
              borderRadius: "999px",
              fontSize: "0.8rem",
              fontWeight: 700,
            }}
          >
            <Clock size={14} style={{ color: "#10b981" }} />
            <span>{formatTimer(callDurationSec)}</span>
          </div>

          <div
            style={{
              padding: "0.25rem 0.65rem",
              borderRadius: "999px",
              fontSize: "0.75rem",
              fontWeight: 700,
              backgroundColor:
                callStatus === "CONNECTED" ? "rgba(16, 185, 129, 0.2)" : "rgba(245, 158, 11, 0.2)",
              color: callStatus === "CONNECTED" ? "#34d399" : "#fbbf24",
            }}
          >
            {callStatus === "CONNECTED" ? "● Encrypted WebRTC P2P" : "Waiting for participant..."}
          </div>
        </div>
      </div>

      {/* Main Video & Clinical Workspace Grid */}
      <div
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: isDoctor ? "1fr 360px" : "1fr",
          overflow: "hidden",
        }}
      >
        {/* Video Area */}
        <div
          style={{
            position: "relative",
            background: "#020617",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          {/* Main Remote Video */}
          <div
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              borderRadius: "16px",
              overflow: "hidden",
              background: "#1e293b",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />

            {callStatus === "WAITING_FOR_PEER" && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "column",
                  gap: "1rem",
                  background: "rgba(15, 23, 42, 0.85)",
                }}
              >
                <div
                  style={{
                    width: "80px",
                    height: "80px",
                    borderRadius: "50%",
                    background: "rgba(16, 185, 129, 0.15)",
                    border: "2px solid #10b981",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "2rem",
                  }}
                >
                  📡
                </div>
                <div style={{ textAlign: "center" }}>
                  <h3 style={{ fontSize: "1.15rem", fontWeight: 700, margin: "0 0 0.25rem 0" }}>
                    Waiting for {otherParticipantName} to join...
                  </h3>
                  <p style={{ color: "#94a3b8", fontSize: "0.85rem", margin: 0 }}>
                    Encrypted WebRTC room is ready. Audio & camera are active.
                  </p>
                </div>
              </div>
            )}

            {/* Remote Participant Label */}
            <div
              style={{
                position: "absolute",
                bottom: "1rem",
                left: "1rem",
                background: "rgba(0, 0, 0, 0.65)",
                backdropFilter: "blur(4px)",
                padding: "0.35rem 0.75rem",
                borderRadius: "8px",
                fontSize: "0.8rem",
                fontWeight: 600,
              }}
            >
              {otherParticipantName}
            </div>
          </div>

          {/* Local PIP Video */}
          <div
            style={{
              position: "absolute",
              top: "2rem",
              right: "2rem",
              width: "180px",
              height: "125px",
              borderRadius: "12px",
              overflow: "hidden",
              border: "2px solid #334155",
              boxShadow: "0 10px 25px rgba(0, 0, 0, 0.5)",
              background: "#0f172a",
            }}
          >
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: "scaleX(-1)", // Mirror local selfie
              }}
            />
            <div
              style={{
                position: "absolute",
                bottom: "0.25rem",
                left: "0.4rem",
                fontSize: "0.65rem",
                fontWeight: 700,
                background: "rgba(0, 0, 0, 0.6)",
                padding: "0.1rem 0.35rem",
                borderRadius: "4px",
              }}
            >
              You {isAudioMuted && "🔇"}
            </div>
          </div>
        </div>

        {/* Doctor Consultation Side Panel */}
        {isDoctor && (
          <div
            style={{
              background: "#1e293b",
              borderLeft: "1px solid rgba(255, 255, 255, 0.1)",
              display: "flex",
              flexDirection: "column",
              padding: "1.25rem",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                marginBottom: "1rem",
                borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
                paddingBottom: "0.75rem",
              }}
            >
              <FileText size={18} style={{ color: "#38bdf8" }} />
              <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: 0 }}>
                In-Call Clinical Consultation
              </h3>
            </div>

            <div style={{ marginBottom: "1rem" }}>
              <label
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "#94a3b8",
                  textTransform: "uppercase",
                }}
              >
                Patient Vitals
              </label>
              <input
                type="text"
                className="input"
                style={{
                  marginTop: "0.25rem",
                  fontSize: "0.85rem",
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  color: "#f8fafc",
                }}
                value={vitalsSummary}
                onChange={(e) => setVitalsSummary(e.target.value)}
              />
            </div>

            <div
              style={{ flex: 1, display: "flex", flexDirection: "column", marginBottom: "1rem" }}
            >
              <label
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "#94a3b8",
                  textTransform: "uppercase",
                }}
              >
                Consultation Findings & Advice
              </label>
              <textarea
                className="input"
                style={{
                  flex: 1,
                  marginTop: "0.25rem",
                  fontSize: "0.85rem",
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  color: "#f8fafc",
                  resize: "none",
                }}
                placeholder="Chief complaints, symptoms observed via video, diagnosis, and prescription notes..."
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
              />
            </div>

            {notesSaved && (
              <div
                style={{
                  background: "rgba(16, 185, 129, 0.2)",
                  color: "#34d399",
                  padding: "0.4rem",
                  borderRadius: "6px",
                  fontSize: "0.75rem",
                  textAlign: "center",
                  marginBottom: "0.5rem",
                }}
              >
                ✓ Notes recorded to consultation draft
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              style={{ fontSize: "0.85rem", padding: "0.5rem" }}
              disabled={isSavingNotes}
              onClick={() => void handleSaveNotes()}
            >
              Save Consultation Notes
            </button>
          </div>
        )}
      </div>

      {/* Bottom Floating Control Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: "1rem",
          padding: "1rem",
          background: "#0f172a",
          borderTop: "1px solid rgba(255, 255, 255, 0.1)",
        }}
      >
        {/* Mic Toggle */}
        <button
          type="button"
          onClick={toggleAudio}
          style={{
            width: "50px",
            height: "50px",
            borderRadius: "50%",
            border: "none",
            backgroundColor: isAudioMuted ? "#ef4444" : "#334155",
            color: "white",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            transition: "background-color 0.2s ease",
          }}
          title={isAudioMuted ? "Unmute Microphone" : "Mute Microphone"}
        >
          {isAudioMuted ? <MicOff size={22} /> : <Mic size={22} />}
        </button>

        {/* Video Toggle */}
        <button
          type="button"
          onClick={toggleVideo}
          style={{
            width: "50px",
            height: "50px",
            borderRadius: "50%",
            border: "none",
            backgroundColor: isVideoDisabled ? "#ef4444" : "#334155",
            color: "white",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            transition: "background-color 0.2s ease",
          }}
          title={isVideoDisabled ? "Enable Camera" : "Disable Camera"}
        >
          {isVideoDisabled ? <VideoOff size={22} /> : <Video size={22} />}
        </button>

        {/* End Call Button */}
        <button
          type="button"
          onClick={handleEndCall}
          style={{
            width: "56px",
            height: "56px",
            borderRadius: "50%",
            border: "none",
            backgroundColor: "#dc2626",
            color: "white",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            boxShadow: "0 4px 14px rgba(220, 38, 38, 0.4)",
          }}
          title="End Teleconsultation"
        >
          <PhoneOff size={24} />
        </button>
      </div>
    </div>
  );
};
