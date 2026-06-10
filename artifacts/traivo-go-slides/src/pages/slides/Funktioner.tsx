export default function Funktioner() {
  return (
    <div className="relative w-screen h-screen overflow-hidden" style={{ background: "linear-gradient(160deg, #1B4B6B 0%, #162e42 100%)" }}>
      <div className="absolute left-0 top-0 bottom-0 w-[0.5vw]" style={{ background: "linear-gradient(180deg, #4A9B9B 0%, #7DBFB0 100%)" }} />

      <div className="absolute top-[7vh] left-[7vw] right-[7vw]">
        <p className="font-display font-bold uppercase tracking-widest mb-[1vh]" style={{ fontSize: "1.4vw", color: "#4A9B9B" }}>
          Kärnfunktioner
        </p>
        <h2 className="font-display font-black tracking-tight" style={{ fontSize: "4vw", color: "#E8F4F8" }}>
          Vad appen ger fältpersonalen
        </h2>
        <div className="h-[0.2vh] w-[8vw] mt-[1.5vh]" style={{ background: "#4A9B9B" }} />
      </div>

      <div className="absolute top-[28vh] left-[7vw] right-[7vw]">
        <div className="grid gap-[2vh]" style={{ gridTemplateColumns: "1fr 1fr", gridTemplateRows: "auto auto auto" }}>
          <div className="flex items-start gap-[1.5vw] p-[2vh_2vw] rounded-lg" style={{ background: "rgba(255,255,255,0.04)", borderLeft: "3px solid #4A9B9B" }}>
            <div className="mt-[0.3vh] shrink-0 w-[0.8vw] h-[0.8vw] rounded-full" style={{ background: "#4A9B9B", marginTop: "0.6vh" }} />
            <div>
              <p className="font-display font-bold" style={{ fontSize: "1.9vw", color: "#7DBFB0" }}>Arbetsorderhantering</p>
              <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Visa, starta, slutföra och rapportera avvikelser på ordrar.</p>
            </div>
          </div>

          <div className="flex items-start gap-[1.5vw] p-[2vh_2vw] rounded-lg" style={{ background: "rgba(255,255,255,0.04)", borderLeft: "3px solid #4A9B9B" }}>
            <div className="mt-[0.3vh] shrink-0 w-[0.8vw] h-[0.8vw] rounded-full" style={{ background: "#4A9B9B", marginTop: "0.6vh" }} />
            <div>
              <p className="font-display font-bold" style={{ fontSize: "1.9vw", color: "#7DBFB0" }}>GPS-navigering</p>
              <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Sväng-för-sväng-navigation och ruoptimering i realtid.</p>
            </div>
          </div>

          <div className="flex items-start gap-[1.5vw] p-[2vh_2vw] rounded-lg" style={{ background: "rgba(255,255,255,0.04)", borderLeft: "3px solid #7DBFB0" }}>
            <div className="mt-[0.3vh] shrink-0 w-[0.8vw] h-[0.8vw] rounded-full" style={{ background: "#7DBFB0", marginTop: "0.6vh" }} />
            <div>
              <p className="font-display font-bold" style={{ fontSize: "1.9vw", color: "#7DBFB0" }}>Inspektionsfoto</p>
              <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Kategoriserade fotoplats — dokumentera direkt vid hämtning.</p>
            </div>
          </div>

          <div className="flex items-start gap-[1.5vw] p-[2vh_2vw] rounded-lg" style={{ background: "rgba(255,255,255,0.04)", borderLeft: "3px solid #7DBFB0" }}>
            <div className="mt-[0.3vh] shrink-0 w-[0.8vw] h-[0.8vw] rounded-full" style={{ background: "#7DBFB0", marginTop: "0.6vh" }} />
            <div>
              <p className="font-display font-bold" style={{ fontSize: "1.9vw", color: "#7DBFB0" }}>Digital signatur</p>
              <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Kunden signerar digitalt direkt i appen vid leverans.</p>
            </div>
          </div>

          <div className="flex items-start gap-[1.5vw] p-[2vh_2vw] rounded-lg" style={{ background: "rgba(255,255,255,0.04)", borderLeft: "3px solid #4A9B9B" }}>
            <div className="mt-[0.3vh] shrink-0 w-[0.8vw] h-[0.8vw] rounded-full" style={{ background: "#4A9B9B", marginTop: "0.6vh" }} />
            <div>
              <p className="font-display font-bold" style={{ fontSize: "1.9vw", color: "#7DBFB0" }}>AI-assistent</p>
              <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>OpenAI-driven kontextuell hjälp för chaufförer i fält.</p>
            </div>
          </div>

          <div className="flex items-start gap-[1.5vw] p-[2vh_2vw] rounded-lg" style={{ background: "rgba(255,255,255,0.04)", borderLeft: "3px solid #4A9B9B" }}>
            <div className="mt-[0.3vh] shrink-0 w-[0.8vw] h-[0.8vw] rounded-full" style={{ background: "#4A9B9B", marginTop: "0.6vh" }} />
            <div>
              <p className="font-display font-bold" style={{ fontSize: "1.9vw", color: "#7DBFB0" }}>Akutjobb i realtid</p>
              <p className="font-body mt-[0.5vh]" style={{ fontSize: "1.7vw", color: "#E8F4F8" }}>Socket.IO-push för brådskande uppdrag direkt till chauffören.</p>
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
