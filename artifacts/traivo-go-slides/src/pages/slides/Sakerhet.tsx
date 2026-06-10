export default function Sakerhet() {
  return (
    <div className="relative w-screen h-screen overflow-hidden" style={{ background: "linear-gradient(160deg, #1B4B6B 0%, #162e42 100%)" }}>
      <div className="absolute left-0 top-0 bottom-0 w-[0.5vw]" style={{ background: "linear-gradient(180deg, #4A9B9B 0%, #7DBFB0 100%)" }} />

      <div className="absolute top-[7vh] left-[7vw] right-[7vw]">
        <p className="font-display font-bold uppercase tracking-widest mb-[1vh]" style={{ fontSize: "1.4vw", color: "#4A9B9B" }}>
          Säkerhetsarkitektur
        </p>
        <h2 className="font-display font-black tracking-tight" style={{ fontSize: "4vw", color: "#E8F4F8" }}>
          Säkerhet
        </h2>
        <div className="h-[0.2vh] w-[8vw] mt-[1.5vh]" style={{ background: "#4A9B9B" }} />
      </div>

      <div className="absolute top-[28vh] left-[7vw] right-[7vw]">
        <div className="flex gap-[2.5vw]">
          <div className="flex flex-col gap-[2vh]" style={{ width: "30vw" }}>
            <div className="p-[2.5vh_2vw] rounded-xl" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.3)" }}>
              <p className="font-display font-bold mb-[1.5vh]" style={{ fontSize: "2vw", color: "#7DBFB0" }}>Autentisering</p>
              <p className="font-body mb-[1vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Bearer-token via Plannix SSO</p>
              <p className="font-body" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>Token lagras i SecureStore (iOS Keychain / Android Keystore). Aldrig i AsyncStorage i klartext.</p>
            </div>
            <div className="p-[2.5vh_2vw] rounded-xl" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.3)" }}>
              <p className="font-display font-bold mb-[1.5vh]" style={{ fontSize: "2vw", color: "#7DBFB0" }}>Rollbaserad åtkomst (RBAC)</p>
              <p className="font-body mb-[1vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Roller: Chaufför, Teamledare, Planerare</p>
              <p className="font-body" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>Varje API-anrop valideras mot användarens roll och tilldelade resurser.</p>
            </div>
          </div>

          <div className="flex flex-col gap-[2vh]" style={{ width: "30vw" }}>
            <div className="p-[2.5vh_2vw] rounded-xl" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.3)" }}>
              <p className="font-display font-bold mb-[1.5vh]" style={{ fontSize: "2vw", color: "#7DBFB0" }}>IDOR-skydd</p>
              <p className="font-body mb-[1vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Resursisolering på serversidan</p>
              <p className="font-body" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>Chaufförer kan bara nå sina egna ordrar. Verifieras i varje route-handler, inte enbart i UI.</p>
            </div>
            <div className="p-[2.5vh_2vw] rounded-xl" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.3)" }}>
              <p className="font-display font-bold mb-[1.5vh]" style={{ fontSize: "2vw", color: "#7DBFB0" }}>Hastighetsbegränsning</p>
              <p className="font-body mb-[1vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Rate limiting per IP och endpoint</p>
              <p className="font-body" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>AI-endpointen har striktare gränser för att begränsa OpenAI-kostnader och brute force.</p>
            </div>
          </div>

          <div className="flex flex-col gap-[2vh] flex-1">
            <div className="p-[2.5vh_2vw] rounded-xl h-full" style={{ background: "rgba(44,62,80,0.6)", border: "1px solid rgba(107,124,140,0.3)" }}>
              <p className="font-display font-bold mb-[2vh]" style={{ fontSize: "2vw", color: "#7DBFB0" }}>Identifierade risker</p>
              <div className="flex flex-col gap-[1.5vh]">
                <div className="flex items-start gap-[1vw]">
                  <div className="w-[0.6vw] h-[0.6vw] rounded-full mt-[0.7vh] shrink-0" style={{ background: "#4A9B9B" }} />
                  <p className="font-body" style={{ fontSize: "1.6vw", color: "#E8F4F8" }}>Foto-exfiltration — inspektion pågår</p>
                </div>
                <div className="flex items-start gap-[1vw]">
                  <div className="w-[0.6vw] h-[0.6vw] rounded-full mt-[0.7vh] shrink-0" style={{ background: "#4A9B9B" }} />
                  <p className="font-body" style={{ fontSize: "1.6vw", color: "#E8F4F8" }}>Token-livslängd — rotation planeras</p>
                </div>
                <div className="flex items-start gap-[1vw]">
                  <div className="w-[0.6vw] h-[0.6vw] rounded-full mt-[0.7vh] shrink-0" style={{ background: "#4A9B9B" }} />
                  <p className="font-body" style={{ fontSize: "1.6vw", color: "#E8F4F8" }}>AI-prompt-injection — sanering av indata</p>
                </div>
                <div className="flex items-start gap-[1vw]">
                  <div className="w-[0.6vw] h-[0.6vw] rounded-full mt-[0.7vh] shrink-0" style={{ background: "#4A9B9B" }} />
                  <p className="font-body" style={{ fontSize: "1.6vw", color: "#E8F4F8" }}>GPS-spoofing — validering på serversidan</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute bottom-[4vh] left-[7vw]">
        <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Traivo Go · Projektpresentation</p>
      </div>
    </div>
  );
}
