export default function Orderflode() {
  return (
    <div className="relative w-screen h-screen overflow-hidden" style={{ background: "linear-gradient(160deg, #1B4B6B 0%, #162e42 100%)" }}>
      <div className="absolute left-0 top-0 bottom-0 w-[0.5vw]" style={{ background: "linear-gradient(180deg, #4A9B9B 0%, #7DBFB0 100%)" }} />

      <div className="absolute top-[7vh] left-[7vw] right-[7vw]">
        <p className="font-display font-bold uppercase tracking-widest mb-[1vh]" style={{ fontSize: "1.4vw", color: "#4A9B9B" }}>
          Arbetsflöde
        </p>
        <h2 className="font-display font-black tracking-tight" style={{ fontSize: "4vw", color: "#E8F4F8" }}>
          Orderstatusflöde
        </h2>
        <div className="h-[0.2vh] w-[8vw] mt-[1.5vh]" style={{ background: "#4A9B9B" }} />
      </div>

      <div className="absolute top-[32vh] left-[7vw] right-[7vw]">
        <div className="flex items-center gap-0">
          <div className="flex flex-col items-center" style={{ width: "20vw" }}>
            <div className="w-[7vw] h-[7vw] rounded-full flex items-center justify-center mb-[2vh]" style={{ background: "linear-gradient(135deg, #1B4B6B 0%, #2C3E50 100%)", border: "2px solid #4A9B9B" }}>
              <span className="font-display font-black" style={{ fontSize: "2.8vw", color: "#4A9B9B" }}>1</span>
            </div>
            <p className="font-display font-bold text-center" style={{ fontSize: "1.9vw", color: "#E8F4F8" }}>Tilldelad</p>
            <p className="font-body text-center mt-[1vh]" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Plannix One skickar order till chaufförens kö</p>
          </div>

          <div className="flex-1 flex flex-col items-center gap-[0.5vh]">
            <div className="w-full h-[0.2vh]" style={{ background: "linear-gradient(90deg, #4A9B9B, #7DBFB0)" }} />
            <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>Acceptera</p>
          </div>

          <div className="flex flex-col items-center" style={{ width: "20vw" }}>
            <div className="w-[7vw] h-[7vw] rounded-full flex items-center justify-center mb-[2vh]" style={{ background: "linear-gradient(135deg, rgba(74,155,155,0.3) 0%, rgba(74,155,155,0.1) 100%)", border: "2px solid #4A9B9B" }}>
              <span className="font-display font-black" style={{ fontSize: "2.8vw", color: "#4A9B9B" }}>2</span>
            </div>
            <p className="font-display font-bold text-center" style={{ fontSize: "1.9vw", color: "#E8F4F8" }}>Pågående</p>
            <p className="font-body text-center mt-[1vh]" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>GPS-tracking aktiverat, timer startar</p>
          </div>

          <div className="flex-1 flex flex-col items-center gap-[0.5vh]">
            <div className="w-full h-[0.2vh]" style={{ background: "linear-gradient(90deg, #7DBFB0, #4A9B9B)" }} />
            <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>Ankomst</p>
          </div>

          <div className="flex flex-col items-center" style={{ width: "20vw" }}>
            <div className="w-[7vw] h-[7vw] rounded-full flex items-center justify-center mb-[2vh]" style={{ background: "linear-gradient(135deg, rgba(125,191,176,0.3) 0%, rgba(125,191,176,0.1) 100%)", border: "2px solid #7DBFB0" }}>
              <span className="font-display font-black" style={{ fontSize: "2.8vw", color: "#7DBFB0" }}>3</span>
            </div>
            <p className="font-display font-bold text-center" style={{ fontSize: "1.9vw", color: "#E8F4F8" }}>Utförd</p>
            <p className="font-body text-center mt-[1vh]" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Foto, signatur och tidregistrering sparas</p>
          </div>

          <div className="flex-1 flex flex-col items-center gap-[0.5vh]">
            <div className="w-full h-[0.2vh]" style={{ background: "linear-gradient(90deg, #4A9B9B, #7DBFB0)" }} />
            <p className="font-body" style={{ fontSize: "1.4vw", color: "#6B7C8C" }}>Synka</p>
          </div>

          <div className="flex flex-col items-center" style={{ width: "20vw" }}>
            <div className="w-[7vw] h-[7vw] rounded-full flex items-center justify-center mb-[2vh]" style={{ background: "linear-gradient(135deg, rgba(125,191,176,0.5) 0%, rgba(74,155,155,0.3) 100%)", border: "2px solid #7DBFB0" }}>
              <span className="font-display font-black" style={{ fontSize: "2.8vw", color: "#7DBFB0" }}>4</span>
            </div>
            <p className="font-display font-bold text-center" style={{ fontSize: "1.9vw", color: "#E8F4F8" }}>Kvitterat</p>
            <p className="font-body text-center mt-[1vh]" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Plannix One bekräftar. Rapport genereras.</p>
          </div>
        </div>

        <div className="mt-[5vh] flex gap-[3vw]">
          <div className="flex-1 p-[2vh_2vw] rounded-lg" style={{ background: "rgba(255,255,255,0.04)", borderTop: "2px solid #4A9B9B" }}>
            <p className="font-display font-bold mb-[1vh]" style={{ fontSize: "1.7vw", color: "#7DBFB0" }}>Avvikelse</p>
            <p className="font-body" style={{ fontSize: "1.6vw", color: "#E8F4F8" }}>Kan rapporteras i steg 2 eller 3. Kategori, foto och notering. Synkas separat till Plannix.</p>
          </div>
          <div className="flex-1 p-[2vh_2vw] rounded-lg" style={{ background: "rgba(255,255,255,0.04)", borderTop: "2px solid #4A9B9B" }}>
            <p className="font-display font-bold mb-[1vh]" style={{ fontSize: "1.7vw", color: "#7DBFB0" }}>Offline-lage</p>
            <p className="font-body" style={{ fontSize: "1.6vw", color: "#E8F4F8" }}>Status och data sparas lokalt. Synkroniseras automatiskt vid nätverksaterkoppling.</p>
          </div>
        </div>
      </div>

      <div className="absolute bottom-[4vh] left-[7vw]">
        <p className="font-body" style={{ fontSize: "1.5vw", color: "#6B7C8C" }}>Traivo Go · Projektpresentation</p>
      </div>
    </div>
  );
}
