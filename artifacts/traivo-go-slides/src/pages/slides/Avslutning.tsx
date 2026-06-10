export default function Avslutning() {
  return (
    <div className="relative w-screen h-screen overflow-hidden" style={{ background: "linear-gradient(135deg, #0f2d42 0%, #1B4B6B 50%, #2C3E50 100%)" }}>
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 20% 50%, rgba(74,155,155,0.12) 0%, transparent 55%)" }} />

      <div className="absolute left-0 top-0 bottom-0 w-[0.5vw]" style={{ background: "linear-gradient(180deg, #4A9B9B 0%, #7DBFB0 100%)" }} />

      <div className="absolute top-[8vh] right-[6vw] flex items-center gap-[1vw]">
        <div className="w-[2.5vw] h-[2.5vw] rounded-full flex items-center justify-center" style={{ background: "#4A9B9B" }}>
          <svg viewBox="0 0 24 24" fill="white" className="w-[1.5vw] h-[1.5vw]">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"/>
          </svg>
        </div>
        <span className="font-display font-bold tracking-widest uppercase" style={{ fontSize: "1.6vw", color: "#7DBFB0", letterSpacing: "0.2em" }}>Plannix</span>
      </div>

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="h-[0.3vh] w-[6vw] mb-[4vh]" style={{ background: "#4A9B9B" }} />
        <h1
          className="font-display font-black tracking-tight text-center leading-none mb-[2vh]"
          style={{ fontSize: "7vw", color: "#E8F4F8", textWrap: "balance" }}
        >
          Traivo Go
        </h1>
        <p
          className="font-body font-semibold text-center mb-[5vh]"
          style={{ fontSize: "2.2vw", color: "#7DBFB0" }}
        >
          Digitalt fältarbete. Nordisk avfallshantering.
        </p>
        <div className="h-[0.15vh] w-[16vw] mb-[5vh]" style={{ background: "rgba(74,155,155,0.4)" }} />
        <div className="flex gap-[6vw]">
          <div className="text-center">
            <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#7DBFB0" }}>Plattform</p>
            <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>iOS + Android</p>
          </div>
          <div className="w-[0.15vw]" style={{ background: "rgba(74,155,155,0.3)" }} />
          <div className="text-center">
            <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#7DBFB0" }}>Stack</p>
            <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>React Native + Express</p>
          </div>
          <div className="w-[0.15vw]" style={{ background: "rgba(74,155,155,0.3)" }} />
          <div className="text-center">
            <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#7DBFB0" }}>Status</p>
            <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>Aktiv utveckling</p>
          </div>
        </div>
      </div>

      <div className="absolute bottom-[5vh] right-[6vw]">
        <p className="font-body text-right" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Juni 2026 · Intern projektdokumentation</p>
      </div>
    </div>
  );
}
