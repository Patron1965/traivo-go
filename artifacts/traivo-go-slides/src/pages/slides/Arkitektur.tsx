export default function Arkitektur() {
  return (
    <div className="relative w-screen h-screen overflow-hidden" style={{ background: "linear-gradient(160deg, #1B4B6B 0%, #162e42 100%)" }}>
      <div className="absolute left-0 top-0 bottom-0 w-[0.5vw]" style={{ background: "linear-gradient(180deg, #4A9B9B 0%, #7DBFB0 100%)" }} />

      <div className="absolute top-[7vh] left-[7vw] right-[7vw]">
        <p className="font-display font-bold uppercase tracking-widest mb-[1vh]" style={{ fontSize: "1.4vw", color: "#4A9B9B" }}>
          Systemdesign
        </p>
        <h2 className="font-display font-black tracking-tight" style={{ fontSize: "4vw", color: "#E8F4F8" }}>
          Arkitektur
        </h2>
        <div className="h-[0.2vh] w-[8vw] mt-[1.5vh]" style={{ background: "#4A9B9B" }} />
      </div>

      <div className="absolute top-[29vh] left-[7vw] right-[7vw]">
        <div className="flex items-center gap-[0vw]">
          <div className="flex flex-col gap-[2vh]" style={{ width: "22vw" }}>
            <div className="p-[2.5vh_2vw] rounded-xl text-center" style={{ background: "linear-gradient(135deg, rgba(74,155,155,0.25) 0%, rgba(74,155,155,0.1) 100%)", border: "2px solid #4A9B9B" }}>
              <p className="font-display font-black tracking-tight" style={{ fontSize: "2.5vw", color: "#E8F4F8" }}>Traivo Go</p>
              <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.5vw", color: "#7DBFB0" }}>React Native / Expo</p>
              <div className="mt-[1.5vh] text-left">
                <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>TanStack Query</p>
                <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>AsyncStorage</p>
                <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>expo-location</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center gap-[1.5vh]" style={{ width: "12vw" }}>
            <div className="flex items-center w-full">
              <div className="flex-1 h-[0.2vh]" style={{ background: "#4A9B9B" }} />
              <div className="px-[0.8vw]">
                <p className="font-body text-center" style={{ fontSize: "1.3vw", color: "#7DBFB0" }}>REST</p>
              </div>
              <div className="flex-1 h-[0.2vh]" style={{ background: "#4A9B9B" }} />
            </div>
            <div className="flex items-center w-full">
              <div className="flex-1 h-[0.15vh]" style={{ background: "rgba(74,155,155,0.5)" }} />
              <div className="px-[0.8vw]">
                <p className="font-body text-center" style={{ fontSize: "1.3vw", color: "#6B7C8C" }}>WS</p>
              </div>
              <div className="flex-1 h-[0.15vh]" style={{ background: "rgba(74,155,155,0.5)" }} />
            </div>
          </div>

          <div className="flex flex-col gap-[2vh]" style={{ width: "24vw" }}>
            <div className="p-[2.5vh_2vw] rounded-xl text-center" style={{ background: "linear-gradient(135deg, rgba(74,155,155,0.2) 0%, rgba(44,62,80,0.4) 100%)", border: "1.5px solid rgba(74,155,155,0.5)" }}>
              <p className="font-display font-black tracking-tight" style={{ fontSize: "2.5vw", color: "#E8F4F8" }}>API Server</p>
              <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.5vw", color: "#7DBFB0" }}>Express 5 + Socket.IO</p>
              <div className="mt-[1.5vh] text-left">
                <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>Bearer-auth middleware</p>
                <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>Rate limiting</p>
                <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>OpenAI-proxy (/api/ai)</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center gap-[1.5vh]" style={{ width: "12vw" }}>
            <div className="flex items-center w-full">
              <div className="flex-1 h-[0.2vh]" style={{ background: "rgba(74,155,155,0.6)" }} />
              <div className="px-[0.8vw]">
                <p className="font-body text-center" style={{ fontSize: "1.3vw", color: "#7DBFB0" }}>proxy</p>
              </div>
              <div className="flex-1 h-[0.2vh]" style={{ background: "rgba(74,155,155,0.6)" }} />
            </div>
          </div>

          <div style={{ width: "22vw" }}>
            <div className="p-[2.5vh_2vw] rounded-xl text-center" style={{ background: "rgba(44,62,80,0.7)", border: "1px solid rgba(107,124,140,0.4)" }}>
              <p className="font-display font-black tracking-tight" style={{ fontSize: "2.5vw", color: "#E8F4F8" }}>Plannix One</p>
              <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.5vw", color: "#7DBFB0" }}>Extern backendsystem</p>
              <div className="mt-[1.5vh] text-left">
                <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>Arbetsordrar</p>
                <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>Kunddata</p>
                <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>Ruttplanering</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-[3.5vh] flex gap-[2vw]">
          <div className="flex-1 p-[1.5vh_2vw] rounded-lg" style={{ background: "rgba(255,255,255,0.04)", borderLeft: "3px solid #7DBFB0" }}>
            <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#7DBFB0" }}>Mock-lage</p>
            <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.6vw", color: "#E8F4F8" }}>Realistisk demodata utan Plannix-anslutning — sätts automatiskt om env-variabler saknas.</p>
          </div>
          <div className="flex-1 p-[1.5vh_2vw] rounded-lg" style={{ background: "rgba(255,255,255,0.04)", borderLeft: "3px solid #4A9B9B" }}>
            <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#7DBFB0" }}>PostgreSQL</p>
            <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.6vw", color: "#E8F4F8" }}>Drizzle ORM — tidposter, push-tokens, platshistorik och inspektionsfoton.</p>
          </div>
        </div>
      </div>

      <div className="absolute bottom-[4vh] left-[7vw]">
        <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Traivo Go · Projektpresentation</p>
      </div>
    </div>
  );
}
