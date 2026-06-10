export default function Navigation() {
  return (
    <div className="relative w-screen h-screen overflow-hidden" style={{ background: "linear-gradient(160deg, #1B4B6B 0%, #162e42 100%)" }}>
      <div className="absolute left-0 top-0 bottom-0 w-[0.5vw]" style={{ background: "linear-gradient(180deg, #4A9B9B 0%, #7DBFB0 100%)" }} />

      <div className="absolute top-[7vh] left-[7vw] right-[7vw]">
        <p className="font-display font-bold uppercase tracking-widest mb-[1vh]" style={{ fontSize: "1.4vw", color: "#4A9B9B" }}>
          Navigationsstruktur
        </p>
        <h2 className="font-display font-black tracking-tight" style={{ fontSize: "4vw", color: "#E8F4F8" }}>
          Skärmar och flöden
        </h2>
        <div className="h-[0.2vh] w-[8vw] mt-[1.5vh]" style={{ background: "#4A9B9B" }} />
      </div>

      <div className="absolute top-[28vh] left-[7vw] right-[7vw] flex gap-[3vw] items-start">
        <div className="flex-1">
          <p className="font-display font-bold uppercase tracking-widest mb-[2vh]" style={{ fontSize: "1.4vw", color: "#7DBFB0" }}>Tab-bar (huvud)</p>
          <div className="flex flex-col gap-[1.2vh]">
            <div className="flex items-center gap-[1.2vw] p-[1.2vh_1.5vw] rounded" style={{ background: "rgba(74,155,155,0.15)" }}>
              <div className="w-[2vw] h-[2vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <svg viewBox="0 0 24 24" fill="white" className="w-[1.2vw] h-[1.2vw]"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
              </div>
              <p className="font-body" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Ordrar</p>
            </div>
            <div className="flex items-center gap-[1.2vw] p-[1.2vh_1.5vw] rounded" style={{ background: "rgba(74,155,155,0.15)" }}>
              <div className="w-[2vw] h-[2vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <svg viewBox="0 0 24 24" fill="white" className="w-[1.2vw] h-[1.2vw]"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
              </div>
              <p className="font-body" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Hem / Dashboard</p>
            </div>
            <div className="flex items-center gap-[1.2vw] p-[1.2vh_1.5vw] rounded" style={{ background: "rgba(74,155,155,0.15)" }}>
              <div className="w-[2vw] h-[2vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <svg viewBox="0 0 24 24" fill="white" className="w-[1.2vw] h-[1.2vw]"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              </div>
              <p className="font-body" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Tidregistrering</p>
            </div>
            <div className="flex items-center gap-[1.2vw] p-[1.2vh_1.5vw] rounded" style={{ background: "rgba(74,155,155,0.15)" }}>
              <div className="w-[2vw] h-[2vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <svg viewBox="0 0 24 24" fill="white" className="w-[1.2vw] h-[1.2vw]"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              </div>
              <p className="font-body" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Team-vy</p>
            </div>
            <div className="flex items-center gap-[1.2vw] p-[1.2vh_1.5vw] rounded" style={{ background: "rgba(74,155,155,0.15)" }}>
              <div className="w-[2vw] h-[2vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <svg viewBox="0 0 24 24" fill="white" className="w-[1.2vw] h-[1.2vw]"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14"/></svg>
              </div>
              <p className="font-body" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>AI-assistent</p>
            </div>
          </div>
        </div>

        <div className="w-[0.15vw] self-stretch" style={{ background: "rgba(74,155,155,0.3)" }} />

        <div className="flex-1">
          <p className="font-display font-bold uppercase tracking-widest mb-[2vh]" style={{ fontSize: "1.4vw", color: "#7DBFB0" }}>Stack-navigator (ordrar)</p>
          <div className="flex flex-col gap-[1.2vh]">
            <div className="p-[1.2vh_1.5vw] rounded" style={{ background: "rgba(255,255,255,0.05)" }}>
              <p className="font-body" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Orderlista</p>
            </div>
            <div className="flex items-center gap-[1vw]">
              <div className="h-[0.15vh] flex-1" style={{ background: "#4A9B9B" }} />
              <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>detalj</p>
              <div className="h-[0.15vh] flex-1" style={{ background: "#4A9B9B" }} />
            </div>
            <div className="p-[1.2vh_1.5vw] rounded" style={{ background: "rgba(255,255,255,0.05)" }}>
              <p className="font-body" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Orderdetalj</p>
            </div>
            <div className="flex items-center gap-[1vw]">
              <div className="h-[0.15vh] flex-1" style={{ background: "#4A9B9B" }} />
              <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>underflöden</p>
              <div className="h-[0.15vh] flex-1" style={{ background: "#4A9B9B" }} />
            </div>
            <div className="flex flex-col gap-[1vh]">
              <div className="p-[1vh_1.5vw] rounded ml-[2vw]" style={{ background: "rgba(255,255,255,0.05)" }}>
                <p className="font-body" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Avvikelserapport</p>
              </div>
              <div className="p-[1vh_1.5vw] rounded ml-[2vw]" style={{ background: "rgba(255,255,255,0.05)" }}>
                <p className="font-body" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Inspektionsfoto</p>
              </div>
              <div className="p-[1vh_1.5vw] rounded ml-[2vw]" style={{ background: "rgba(255,255,255,0.05)" }}>
                <p className="font-body" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Kundkvittens</p>
              </div>
            </div>
          </div>
        </div>

        <div className="w-[0.15vw] self-stretch" style={{ background: "rgba(74,155,155,0.3)" }} />

        <div className="flex-1">
          <p className="font-display font-bold uppercase tracking-widest mb-[2vh]" style={{ fontSize: "1.4vw", color: "#7DBFB0" }}>Arkitektur</p>
          <div className="p-[2vh_2vw] rounded-lg" style={{ background: "rgba(74,155,155,0.1)", border: "1px solid rgba(74,155,155,0.2)" }}>
            <p className="font-body mb-[1vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>expo-router som ingångspunkt</p>
            <p className="font-body mb-[1.5vh]" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>Full navigatortree i NavigationIndependentTree inuti app/index.tsx</p>
            <div className="h-[0.1vh] w-full mb-[1.5vh]" style={{ background: "rgba(74,155,155,0.3)" }} />
            <p className="font-body" style={{ fontSize: "1.6vw", color: "#7DBFB0" }}>React Navigation v7 — Tab + Stack</p>
          </div>
        </div>
      </div>

      <div className="absolute bottom-[4vh] left-[7vw]">
        <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Traivo Go · Projektpresentation</p>
      </div>
    </div>
  );
}
