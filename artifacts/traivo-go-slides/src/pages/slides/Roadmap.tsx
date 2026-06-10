export default function Roadmap() {
  return (
    <div className="relative w-screen h-screen overflow-hidden" style={{ background: "linear-gradient(160deg, #1B4B6B 0%, #162e42 100%)" }}>
      <div className="absolute left-0 top-0 bottom-0 w-[0.5vw]" style={{ background: "linear-gradient(180deg, #4A9B9B 0%, #7DBFB0 100%)" }} />

      <div className="absolute top-[7vh] left-[7vw] right-[7vw]">
        <p className="font-display font-bold uppercase tracking-widest mb-[1vh]" style={{ fontSize: "1.4vw", color: "#4A9B9B" }}>
          Nästa steg
        </p>
        <h2 className="font-display font-black tracking-tight" style={{ fontSize: "4vw", color: "#E8F4F8" }}>
          Roadmap
        </h2>
        <div className="h-[0.2vh] w-[8vw] mt-[1.5vh]" style={{ background: "#4A9B9B" }} />
      </div>

      <div className="absolute top-[28vh] left-[7vw] right-[7vw]">
        <div className="flex gap-[2.5vw]">
          <div className="flex flex-col gap-[1.5vh] flex-1">
            <p className="font-display font-bold uppercase tracking-widest mb-[0.5vh]" style={{ fontSize: "1.3vw", color: "#7DBFB0" }}>Stabilitet</p>
            <div className="flex items-start gap-[1.2vw] p-[1.8vh_1.5vw] rounded-lg" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.25)" }}>
              <div className="w-[0.8vw] h-[0.8vw] rounded-full shrink-0 mt-[0.6vh]" style={{ background: "#4A9B9B" }} />
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Paketversioner</p>
                <p className="font-body mt-[0.3vh]" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Lösa kompatibilitetsvarningar för stabil körning på riktiga enheter</p>
              </div>
            </div>
            <div className="flex items-start gap-[1.2vw] p-[1.8vh_1.5vw] rounded-lg" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.25)" }}>
              <div className="w-[0.8vw] h-[0.8vw] rounded-full shrink-0 mt-[0.6vh]" style={{ background: "#4A9B9B" }} />
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Rensa backup</p>
                <p className="font-body mt-[0.3vh]" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Ta bort .migration-backup när portningen är bekräftad stabil</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-[1.5vh] flex-1">
            <p className="font-display font-bold uppercase tracking-widest mb-[0.5vh]" style={{ fontSize: "1.3vw", color: "#7DBFB0" }}>Integration</p>
            <div className="flex items-start gap-[1.2vw] p-[1.8vh_1.5vw] rounded-lg" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.25)" }}>
              <div className="w-[0.8vw] h-[0.8vw] rounded-full shrink-0 mt-[0.6vh]" style={{ background: "#7DBFB0" }} />
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Live API-anslutningar</p>
                <p className="font-body mt-[0.3vh]" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Ersätt hårdkodad testdata med riktiga Plannix One-anrop</p>
              </div>
            </div>
            <div className="flex items-start gap-[1.2vw] p-[1.8vh_1.5vw] rounded-lg" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.25)" }}>
              <div className="w-[0.8vw] h-[0.8vw] rounded-full shrink-0 mt-[0.6vh]" style={{ background: "#7DBFB0" }} />
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Push-notiser</p>
                <p className="font-body mt-[0.3vh]" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Expo Push Notifications för akutjobb utanför appen</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-[1.5vh] flex-1">
            <p className="font-display font-bold uppercase tracking-widest mb-[0.5vh]" style={{ fontSize: "1.3vw", color: "#7DBFB0" }}>Kvalitet</p>
            <div className="flex items-start gap-[1.2vw] p-[1.8vh_1.5vw] rounded-lg" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.25)" }}>
              <div className="w-[0.8vw] h-[0.8vw] rounded-full shrink-0 mt-[0.6vh]" style={{ background: "#4A9B9B" }} />
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>TypeScript-typer</p>
                <p className="font-body mt-[0.3vh]" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Ta bort @ts-nocheck gradvis från Express 5-porterade route-handlers</p>
              </div>
            </div>
            <div className="flex items-start gap-[1.2vw] p-[1.8vh_1.5vw] rounded-lg" style={{ background: "rgba(74,155,155,0.12)", border: "1px solid rgba(74,155,155,0.25)" }}>
              <div className="w-[0.8vw] h-[0.8vw] rounded-full shrink-0 mt-[0.6vh]" style={{ background: "#4A9B9B" }} />
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>E2E-tester</p>
                <p className="font-body mt-[0.3vh]" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Kritiska flöden: inloggning, orderhantering, offline-synk</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-[3.5vh] p-[2vh_2.5vw] rounded-xl" style={{ background: "rgba(44,62,80,0.5)", border: "1px solid rgba(74,155,155,0.2)" }}>
          <div className="flex items-center gap-[2vw]">
            <div className="h-[3vh] w-[0.3vw] rounded" style={{ background: "#4A9B9B" }} />
            <p className="font-display font-bold" style={{ fontSize: "1.8vw", color: "#7DBFB0" }}>Malnivaa:</p>
            <p className="font-body" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Produktion med fullständig Plannix One-integration — klar för pilotkunder i Norden</p>
          </div>
        </div>
      </div>

      <div className="absolute bottom-[4vh] left-[7vw]">
        <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Traivo Go · Projektpresentation</p>
      </div>
    </div>
  );
}
