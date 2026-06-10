export default function Oversikt() {
  return (
    <div className="relative w-screen h-screen overflow-hidden" style={{ background: "linear-gradient(160deg, #1B4B6B 0%, #162e42 100%)" }}>
      <div className="absolute left-0 top-0 bottom-0 w-[0.5vw]" style={{ background: "linear-gradient(180deg, #4A9B9B 0%, #7DBFB0 100%)" }} />

      <div className="absolute top-[8vh] left-[7vw] right-[7vw]">
        <p className="font-display font-bold uppercase tracking-widest mb-[1.5vh]" style={{ fontSize: "1.4vw", color: "#4A9B9B" }}>
          Vad är Traivo Go?
        </p>
        <h2 className="font-display font-black tracking-tight" style={{ fontSize: "4.5vw", color: "#E8F4F8", textWrap: "balance" }}>
          Fältapp för avfallshanteringens chaufförer
        </h2>
        <div className="h-[0.2vh] w-[8vw] mt-[2vh]" style={{ background: "#4A9B9B" }} />
      </div>

      <div className="absolute top-[34vh] left-[7vw] right-[7vw] flex gap-[3vw]">
        <div className="flex-1 rounded-lg p-[3vh_2.5vw]" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.25)" }}>
          <div className="w-[3vw] h-[3vw] rounded mb-[2vh] flex items-center justify-center" style={{ background: "rgba(74,155,155,0.2)" }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="#4A9B9B" strokeWidth="2" className="w-[1.8vw] h-[1.8vw]">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
          </div>
          <h3 className="font-display font-bold mb-[1.5vh]" style={{ fontSize: "2vw", color: "#7DBFB0" }}>Målgrupp</h3>
          <p className="font-body" style={{ fontSize: "1.8vw", color: "#E8F4F8", lineHeight: "1.5" }}>
            Chaufförer och fältpersonal hos nordiska avfallsbolag som använder Plannix One som backendsystem.
          </p>
        </div>

        <div className="flex-1 rounded-lg p-[3vh_2.5vw]" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.25)" }}>
          <div className="w-[3vw] h-[3vw] rounded mb-[2vh] flex items-center justify-center" style={{ background: "rgba(74,155,155,0.2)" }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="#4A9B9B" strokeWidth="2" className="w-[1.8vw] h-[1.8vw]">
              <rect x="5" y="2" width="14" height="20" rx="2" ry="2"/>
              <line x1="12" y1="18" x2="12.01" y2="18"/>
            </svg>
          </div>
          <h3 className="font-display font-bold mb-[1.5vh]" style={{ fontSize: "2vw", color: "#7DBFB0" }}>Plattform</h3>
          <p className="font-body" style={{ fontSize: "1.8vw", color: "#E8F4F8", lineHeight: "1.5" }}>
            React Native + Expo. Körs på iOS och Android. Offline-kapabel med synkronisering när anslutning återupprättas.
          </p>
        </div>

        <div className="flex-1 rounded-lg p-[3vh_2.5vw]" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.25)" }}>
          <div className="w-[3vw] h-[3vw] rounded mb-[2vh] flex items-center justify-center" style={{ background: "rgba(74,155,155,0.2)" }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="#4A9B9B" strokeWidth="2" className="w-[1.8vw] h-[1.8vw]">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
            </svg>
          </div>
          <h3 className="font-display font-bold mb-[1.5vh]" style={{ fontSize: "2vw", color: "#7DBFB0" }}>Syfte</h3>
          <p className="font-body" style={{ fontSize: "1.8vw", color: "#E8F4F8", lineHeight: "1.5" }}>
            Digitalisera arbetsorderflödet — från tilldelning till kvittens — och ersätta papper och manuella processer.
          </p>
        </div>
      </div>

      <div className="absolute bottom-[5vh] left-[7vw]">
        <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Traivo Go · Projektpresentation</p>
      </div>
    </div>
  );
}
