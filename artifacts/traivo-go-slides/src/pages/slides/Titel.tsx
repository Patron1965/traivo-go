export default function Titel() {
  return (
    <div className="relative w-screen h-screen overflow-hidden" style={{ background: "linear-gradient(135deg, #0f2d42 0%, #1B4B6B 50%, #2C3E50 100%)" }}>
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 80% 50%, rgba(74,155,155,0.15) 0%, transparent 60%)" }} />

      <div className="absolute left-0 top-0 bottom-0 w-[0.5vw]" style={{ background: "linear-gradient(180deg, #4A9B9B 0%, #7DBFB0 100%)" }} />

      <div className="absolute top-[8vh] right-[6vw] flex items-center gap-[1vw]">
        <div className="w-[2.5vw] h-[2.5vw] rounded-full flex items-center justify-center" style={{ background: "#4A9B9B" }}>
          <svg viewBox="0 0 24 24" fill="white" className="w-[1.5vw] h-[1.5vw]">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"/>
          </svg>
        </div>
        <span className="font-display font-700 tracking-widest uppercase text-[1.6vw]" style={{ color: "#7DBFB0", letterSpacing: "0.2em" }}>Plannix</span>
      </div>

      <div className="absolute left-[8vw] top-1/2 -translate-y-1/2">
        <div className="h-[0.3vh] w-[6vw] mb-[3vh]" style={{ background: "#4A9B9B" }} />
        <h1
          className="font-display font-black tracking-tight leading-none mb-[2.5vh]"
          style={{ fontSize: "8.5vw", color: "#E8F4F8", textWrap: "balance", lineHeight: "0.95" }}
        >
          Traivo Go
        </h1>
        <p
          className="font-body font-semibold mb-[4vh]"
          style={{ fontSize: "2.2vw", color: "#7DBFB0", letterSpacing: "0.05em" }}
        >
          Fältapp för nordisk avfallshantering
        </p>
        <p
          className="font-body"
          style={{ fontSize: "1.8vw", color: "#6B7C8C" }}
        >
          React Native · Expo · Express · PostgreSQL
        </p>
        <div className="mt-[4vh] h-[0.15vh] w-[20vw]" style={{ background: "rgba(74,155,155,0.4)" }} />
        <p className="mt-[2vh] font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>
          Juni 2026
        </p>
      </div>

      <div className="absolute bottom-[6vh] right-[6vw]">
        <div className="text-right">
          <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Intern projektdokumentation</p>
        </div>
      </div>
    </div>
  );
}
