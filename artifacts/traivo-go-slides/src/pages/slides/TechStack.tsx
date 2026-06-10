export default function TechStack() {
  return (
    <div className="relative w-screen h-screen overflow-hidden" style={{ background: "linear-gradient(160deg, #1B4B6B 0%, #162e42 100%)" }}>
      <div className="absolute left-0 top-0 bottom-0 w-[0.5vw]" style={{ background: "linear-gradient(180deg, #4A9B9B 0%, #7DBFB0 100%)" }} />

      <div className="absolute top-[7vh] left-[7vw] right-[7vw]">
        <p className="font-display font-bold uppercase tracking-widest mb-[1vh]" style={{ fontSize: "1.4vw", color: "#4A9B9B" }}>
          Teknikval
        </p>
        <h2 className="font-display font-black tracking-tight" style={{ fontSize: "4vw", color: "#E8F4F8" }}>
          Tech Stack
        </h2>
        <div className="h-[0.2vh] w-[8vw] mt-[1.5vh]" style={{ background: "#4A9B9B" }} />
      </div>

      <div className="absolute top-[28vh] left-[7vw] right-[7vw]">
        <div className="flex gap-[2.5vw]">
          <div className="flex-1 flex flex-col gap-[1.5vh]">
            <p className="font-display font-bold uppercase tracking-widest mb-[0.5vh]" style={{ fontSize: "1.3vw", color: "#7DBFB0" }}>Mobil</p>
            <div className="p-[1.5vh_1.8vw] rounded-lg flex items-center gap-[1.5vw]" style={{ background: "rgba(74,155,155,0.15)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <div className="w-[3vw] h-[3vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <span className="font-display font-black" style={{ fontSize: "1.4vw", color: "white" }}>RN</span>
              </div>
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>React Native</p>
                <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Cross-platform iOS + Android</p>
              </div>
            </div>
            <div className="p-[1.5vh_1.8vw] rounded-lg flex items-center gap-[1.5vw]" style={{ background: "rgba(74,155,155,0.15)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <div className="w-[3vw] h-[3vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <span className="font-display font-black" style={{ fontSize: "1.4vw", color: "white" }}>Ex</span>
              </div>
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Expo ~54</p>
                <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>SDK, build, OTA-uppdatering</p>
              </div>
            </div>
            <div className="p-[1.5vh_1.8vw] rounded-lg flex items-center gap-[1.5vw]" style={{ background: "rgba(74,155,155,0.15)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <div className="w-[3vw] h-[3vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <span className="font-display font-black" style={{ fontSize: "1.4vw", color: "white" }}>TS</span>
              </div>
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>TypeScript 5.9</p>
                <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Strikt typing i hela stacken</p>
              </div>
            </div>
            <div className="p-[1.5vh_1.8vw] rounded-lg flex items-center gap-[1.5vw]" style={{ background: "rgba(74,155,155,0.15)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <div className="w-[3vw] h-[3vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <span className="font-display font-black" style={{ fontSize: "1.4vw", color: "white" }}>TQ</span>
              </div>
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>TanStack Query</p>
                <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Datahämtning + cachehantering</p>
              </div>
            </div>
          </div>

          <div className="w-[0.15vw] self-stretch" style={{ background: "rgba(74,155,155,0.25)" }} />

          <div className="flex-1 flex flex-col gap-[1.5vh]">
            <p className="font-display font-bold uppercase tracking-widest mb-[0.5vh]" style={{ fontSize: "1.3vw", color: "#7DBFB0" }}>Backend</p>
            <div className="p-[1.5vh_1.8vw] rounded-lg flex items-center gap-[1.5vw]" style={{ background: "rgba(74,155,155,0.15)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <div className="w-[3vw] h-[3vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <span className="font-display font-black" style={{ fontSize: "1.4vw", color: "white" }}>Ex</span>
              </div>
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Express 5</p>
                <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>REST API + middleware</p>
              </div>
            </div>
            <div className="p-[1.5vh_1.8vw] rounded-lg flex items-center gap-[1.5vw]" style={{ background: "rgba(74,155,155,0.15)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <div className="w-[3vw] h-[3vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <span className="font-display font-black" style={{ fontSize: "1.4vw", color: "white" }}>Sk</span>
              </div>
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Socket.IO</p>
                <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Realtidsuppdateringar, push</p>
              </div>
            </div>
            <div className="p-[1.5vh_1.8vw] rounded-lg flex items-center gap-[1.5vw]" style={{ background: "rgba(74,155,155,0.15)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <div className="w-[3vw] h-[3vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <span className="font-display font-black" style={{ fontSize: "1.4vw", color: "white" }}>PG</span>
              </div>
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>PostgreSQL + Drizzle</p>
                <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>ORM med typsäkert schema</p>
              </div>
            </div>
            <div className="p-[1.5vh_1.8vw] rounded-lg flex items-center gap-[1.5vw]" style={{ background: "rgba(74,155,155,0.15)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <div className="w-[3vw] h-[3vw] rounded flex items-center justify-center shrink-0" style={{ background: "#4A9B9B" }}>
                <span className="font-display font-black" style={{ fontSize: "1.4vw", color: "white" }}>Zd</span>
              </div>
              <div>
                <p className="font-display font-bold" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Zod v4</p>
                <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Runtime-validering + codegen</p>
              </div>
            </div>
          </div>

          <div className="w-[0.15vw] self-stretch" style={{ background: "rgba(74,155,155,0.25)" }} />

          <div className="flex-1 flex flex-col gap-[1.5vh]">
            <p className="font-display font-bold uppercase tracking-widest mb-[0.5vh]" style={{ fontSize: "1.3vw", color: "#7DBFB0" }}>Infrastruktur</p>
            <div className="p-[2.5vh_1.8vw] rounded-lg" style={{ background: "rgba(74,155,155,0.1)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <p className="font-display font-bold mb-[1vh]" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>pnpm workspaces</p>
              <p className="font-body" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>Monorepo: fltapp + api-server + lib/*</p>
            </div>
            <div className="p-[2.5vh_1.8vw] rounded-lg" style={{ background: "rgba(74,155,155,0.1)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <p className="font-display font-bold mb-[1vh]" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Orval + OpenAPI</p>
              <p className="font-body" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>Kodgenererade hooks och Zod-scheman</p>
            </div>
            <div className="p-[2.5vh_1.8vw] rounded-lg" style={{ background: "rgba(74,155,155,0.1)", border: "1px solid rgba(74,155,155,0.2)" }}>
              <p className="font-display font-bold mb-[1vh]" style={{ fontSize: "1.8vw", color: "#E8F4F8" }}>Node.js 24</p>
              <p className="font-body" style={{ fontSize: "1.6vw", color: "#6B7C8C" }}>ESM-moduler, esbuild CJS-bundle</p>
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
