import SwiftUI
import CoreImage
import AVFoundation

private let gold=Color(red:0.91,green:0.77,blue:0.52)
private let ivory=Color(red:1,green:0.95,blue:0.84)

final class Host: NSObject, ObservableObject, AVAudioPlayerDelegate {
    private let server=TableServer()
    func photo(_ id:String)->UIImage? {server.photo(id)}
    private var port:UInt16=0
    private var timer:Timer?
    private var theme:AVAudioPlayer?
    private var sound:AVAudioPlayer?
    private var track=0
    private var queue=[String]()
    let names=(try? JSONDecoder().decode([[String]].self,from:Data(contentsOf:asset("names.json")))) ?? []
    let cast=(try? JSONDecoder().decode([[String]].self,from:Data(contentsOf:asset("cast.json")))) ?? []
    private lazy var portraits=UIImage(contentsOfFile:asset("cast.png").path)?.cgImage
    func portrait(_ index:Int)->UIImage?{
        guard let sheet=portraits else{return nil}
        let w=sheet.width/3,h=sheet.height/2
        let rect=CGRect(x:(index%3)*w,y:(index/3)*h,width:w,height:h)
        guard let frame=sheet.cropping(to:rect) else{return nil}
        return UIImage(cgImage:frame)
    }
    @Published var opening=true
    @Published var revealed=false
    @Published var board=Board()
    @Published var url=""
    @Published var issue=""
    @Published var qr:UIImage?
    @Published var muted=false
    @Published var message=""
    override init(){
        super.init()
        server.failure={ [weak self] text in self?.issue=text }
        server.started={ [weak self] value in self?.port=value;self?.refresh() }
        server.start()
        timer=Timer.scheduledTimer(withTimeInterval:0.45,repeats:true){[weak self] _ in self?.refresh()}
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        playMusic()
    }
    private func playMusic(){
        theme=try? AVAudioPlayer(contentsOf:asset(track==0 ? "theme.m4a":"lounge.m4a"))
        theme?.delegate=self;theme?.volume=0.28
        if !muted {theme?.play()}
    }
    func audioPlayerDidFinishPlaying(_ player:AVAudioPlayer,successfully flag:Bool){
        if player===theme{track=1-track;playMusic()}
        else if player===sound{
            if queue.isEmpty {theme?.setVolume(0.28,fadeDuration:0.6)}
            else {playNext()}
        }
    }
    func toggle(){
        muted.toggle()
        if muted {theme?.pause();sound?.stop();queue=[]}
        else {theme?.volume=0.28;theme?.play()}
    }
    private func cue(_ name:String){speak([name])}
    private func speak(_ lines:[String]){
        guard !muted else{return}
        queue=lines
        playNext()
    }
    private func playNext(){
        guard !queue.isEmpty else{return}
        let name=queue.removeFirst()
        sound=try? AVAudioPlayer(contentsOf:asset(name+".mp3"))
        sound?.delegate=self;theme?.setVolume(0.09,fadeDuration:0.18);sound?.play()
    }
    func perform(_ action:String){
        if action=="retry"{issue="";server.start()}
        else{server.command(action);refresh()}
    }
    private func refresh(){
        guard let next=server.state() else{issue="Game files unavailable";return}
        if next.phase=="play" && board.phase=="lobby" {cue("intro");message="Find the killer, the weapon and the scene of the crime."}
        if next.chance != nil && next.chance != board.chance {cue("paper")}
        if next.event != board.event,let event=next.event{
            if event.kind=="clue" && event.index<6 {
                message=event.name+" searched the "+names[2][event.index]
                cue("door")
            }else if event.kind=="clue" {
                message=event.name+" interviewed "+names[0][event.index-6]
                cue("reply"+String(event.index-6)+String(event.take ?? 0))
            }else if let guess=event.guess,guess.count==3{
                message=""
                speak(["charge0","charge"+String(1+guess[0]),"charge"+String(7+guess[1]),"charge"+String(13+guess[2])])
            }
        }
        if next.event == nil && board.event != nil {message=""}
        if next != board {board=next}
        guard port>0 else{return}
        guard let ip=TableServer.address() else {
            if !url.isEmpty{url="";qr=nil}
            if issue.isEmpty{issue="Connect Apple TV to the local network."}
            return
        }
        let link="http://\(ip):\(port)/?join=\(next.code)"
        if link != url {
            url=link;issue=""
            guard let filter=CIFilter(name:"CIQRCodeGenerator") else{return}
            filter.setValue(Data(link.utf8),forKey:"inputMessage")
            filter.setValue("M",forKey:"inputCorrectionLevel")
            if let image=filter.outputImage?.transformed(by:CGAffineTransform(scaleX:12,y:12)),let cg=CIContext().createCGImage(image,from:image.extent){
                qr=UIImage(cgImage:cg)
                #if DEBUG
                print("Lobby QR ready",link)
                #endif
            }
        }
    }
}

// A single muted player stays behind the board through lobby and turn changes.
private struct CityFilm:UIViewRepresentable {
    final class Surface:UIView {
        override class var layerClass:AnyClass { AVPlayerLayer.self }
        let player=AVQueuePlayer()
        var loop:AVPlayerLooper?
        #if DEBUG
        private var firstFrame:NSKeyValueObservation?
        #endif
        func prepare() {
            let url=asset("city.mp4")
            guard FileManager.default.fileExists(atPath:url.path),let layer=layer as? AVPlayerLayer else{return}
            player.isMuted=true
            player.preventsDisplaySleepDuringVideoPlayback=false
            layer.videoGravity = .resizeAspectFill
            layer.player=player
            #if DEBUG
            firstFrame=layer.observe(\.isReadyForDisplay,options:[.new]){ _,change in
                if change.newValue==true {print("City film ready for display")}
            }
            #endif
            loop=AVPlayerLooper(player:player,templateItem:AVPlayerItem(url:url))
        }
    }
    @Environment(\.scenePhase) private var phase
    func makeUIView(context:Context)->Surface {
        let surface=Surface()
        surface.isUserInteractionEnabled=false
        surface.prepare()
        return surface
    }
    func updateUIView(_ surface:Surface,context:Context) {
        if phase == .active {surface.player.play()} else {surface.player.pause()}
    }
    static func dismantleUIView(_ surface:Surface,coordinator:()) {
        surface.player.pause()
        surface.loop?.disableLooping()
        surface.player.removeAllItems()
    }
}

struct TVScreen:View {
    @StateObject private var host=Host()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private var b:Board{host.board}
    private var active:Board.Player?{b.players.first{$0.id==b.turn}}
    private var ready:Int{b.players.filter(\.online).count}
    // Reserve room for the remote buttons and turn header at a full table.
    private var photoSize:CGFloat {
        switch b.players.count {
        case 6:return 64
        case 5:return 78
        case 4:return b.phase=="play" ? 114 : 96
        case 3:return b.phase=="play" ? 146 : 120
        default:return b.phase=="play" ? 186 : 152
        }
    }
    private let colors:[Color]=[gold,.cyan,.red,.green,.purple,.white]
    var body: some View{
        GeometryReader{ geo in
            ZStack{
                Color.black
                ZStack {
                    if let city=UIImage(contentsOfFile:asset("city.png").path){
                        Image(uiImage:city).resizable().scaledToFill().saturation(0.12)
                    }
                    if !reduceMotion {CityFilm()}
                }.frame(width:1920,height:1080).clipped().opacity(0.6).accessibilityHidden(true)
                VStack(spacing:0){
                    HStack{
                        Text("THE LAST ALIBI").font(.custom("Baskerville",size:58)).tracking(6)
                        Spacer()
                        Text("HOTEL MERIDIAN   ◆   1938").font(.system(size:25,weight:.medium)).tracking(5).foregroundStyle(gold)
                    }
                    Divider().background(gold).padding(.top,18)
                    HStack(spacing:16){
                        if b.phase=="lobby" {invite}
                        else if b.phase=="end" {verdict}
                        else { investigation }
                        VStack(alignment:.leading,spacing:b.players.count>4 ? 10 : 16){
                            HStack {
                                Text("DETECTIVES    \(b.players.count) / 6")
                                Spacer()
                                if b.phase=="play" {Text("TURN  \(b.ply)").monospacedDigit()}
                            }.font(.system(size:24,weight:.semibold)).tracking(2).foregroundStyle(gold)
                            if b.players.count>4 && b.players.contains(where:{$0.portrait}) {
                                portraitGrid
                            }else{
                                ForEach(Array(b.players.enumerated()),id:\.element.id){i,p in
                                    detectiveRow(p,index:i)
                                }
                            }
                            if b.players.isEmpty{Text("Waiting for players…").foregroundStyle(.secondary)}
                            Spacer()
                            if !host.issue.isEmpty{
                                Text(host.issue).font(.system(size:24))
                                Button("Retry"){host.perform("retry")}
                            }else if b.phase=="lobby"{
                                Button("Start investigation"){host.perform("start")}.disabled(ready<2)
                                Text(ready<2 ? "At least two detectives are needed.":"Start here or from the first phone.").font(.system(size:23))
                            }else if b.phase=="end"{
                                Button("Next case"){host.perform("again")}
                            }else{
                                if let active {
                                    Text(b.event?.guess != nil ? "Reading the accusation…":!active.online ? "Waiting for reconnection…":b.acted ? "Next turn starts automatically.":"Search, interview or accuse.")
                                        .font(.system(size:24)).foregroundStyle(ivory)
                                        .fixedSize(horizontal:false,vertical:true)
                                }
                            }
                            Button(host.muted ? "Sound on":"Mute"){host.toggle()}
                        }.frame(width:484).padding(.horizontal,30).padding(.vertical,24).background(Color.black.opacity(0.74))
                    }.padding(.top,28)
                }.padding(.horizontal,90).padding(.vertical,64)
                 .opacity(host.opening && !reduceMotion ? 0:1)
                 .allowsHitTesting(!host.opening || reduceMotion)
                 .accessibilityHidden(host.opening && !reduceMotion)
                if host.opening && !reduceMotion,let title=UIImage(contentsOfFile:asset("title.png").path){
                    Image(uiImage:title).resizable().scaledToFit().frame(width:1450)
                        .shadow(color:.black,radius:14,y:6)
                        .scaleEffect(host.revealed ? 1:0.94).opacity(host.revealed ? 1:0)
                        .accessibilityLabel("The Last Alibi, Hotel Meridian, 1938")
                }
            }.frame(width:1920,height:1080).clipped().foregroundStyle(ivory)
            .scaleEffect(min(geo.size.width/1920,geo.size.height/1080))
            .frame(width:geo.size.width,height:geo.size.height)
        }.ignoresSafeArea().onAppear{UIApplication.shared.isIdleTimerDisabled=true}
        .task {
            guard host.opening else{return}
            if reduceMotion {host.opening=false;return}
            withAnimation(.easeOut(duration:1.15)){host.revealed=true}
            try? await Task.sleep(nanoseconds:2_850_000_000)
            withAnimation(.easeInOut(duration:0.85)){host.opening=false}
        }
    }
    @ViewBuilder private func detectivePhoto(_ player:Board.Player,size:CGFloat)->some View {
        if player.portrait,let image=host.photo(player.id) {
            Image(uiImage:image).resizable().scaledToFill().frame(width:size,height:size)
                .clipped().overlay(Rectangle().stroke(ivory,lineWidth:2)).accessibilityHidden(true)
        }
    }
    private func detectiveRow(_ p:Board.Player,index:Int)->some View {
        let current=b.phase=="play" && p.id==b.turn
        return HStack(spacing:16){
            detectivePhoto(p,size:photoSize)
            VStack(alignment:.leading,spacing:4){
                HStack(spacing:10){
                    Text("◆").font(.system(size:21)).foregroundStyle(colors[index])
                    Text(p.name).lineLimit(1).minimumScaleFactor(0.52)
                        .foregroundStyle(current ? gold:ivory)
                }
                Text(!p.online ? "Away":p.failed ? "Out":b.phase=="lobby" ? "Ready":"\(p.count) / 18 clues")
                    .font(.system(size:22)).foregroundStyle(current ? ivory:gold)
            }
            Spacer(minLength:0)
            if current {Image(systemName:"arrowtriangle.left.fill").font(.system(size:25)).foregroundStyle(gold)}
        }.font(.system(size:b.players.count>4 ? 28 : 33,weight:current ? .bold:.medium))
         .padding(.horizontal,12).padding(.vertical,4)
         .turnHighlight(current)
    }
    private var portraitGrid:some View {
        LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:12),count:3),spacing:14){
            ForEach(Array(b.players.enumerated()),id:\.element.id){i,p in
                let current=b.phase=="play" && p.id==b.turn
                VStack(spacing:4){
                    ZStack {
                        Rectangle().fill(Color.white.opacity(0.055))
                        Text(String(p.name.prefix(1))).font(.custom("Baskerville",size:65)).foregroundStyle(colors[i])
                        detectivePhoto(p,size:122)
                    }.frame(width:122,height:122)
                     .overlay(Rectangle().stroke(colors[i],lineWidth:3))
                     .overlay(alignment:.topLeading){
                         if current {
                             Image(systemName:"arrowtriangle.right.fill").font(.system(size:18))
                                 .foregroundStyle(.black).frame(width:34,height:34).background(gold)
                         }
                     }
                    Text(p.name).font(.system(size:24,weight:current ? .bold:.medium)).lineLimit(1).minimumScaleFactor(0.52)
                        .foregroundStyle(current ? gold:ivory)
                    Text(!p.online ? "Away":p.failed ? "Out":b.phase=="lobby" ? "Ready":"\(p.count) / 18")
                        .font(.system(size:21)).foregroundStyle(gold)
                }.frame(maxWidth:.infinity).padding(.vertical,9).turnHighlight(current)
            }
        }
    }
    private var investigation:some View{
        ZStack {
            Hotel(board:b)
            if let guess=b.event?.guess,guess.count==3{
                Color.black.opacity(0.88)
                VStack(spacing:32){
                    Text("THE ACCUSATION").font(.system(size:26,weight:.medium)).tracking(8).foregroundStyle(gold)
                    if let image=host.portrait(guess[0]){
                        Image(uiImage:image).resizable().scaledToFill().frame(width:268,height:268).clipped().padding(9).background(ivory)
                    }
                    Text(host.names[0][guess[0]]).font(.custom("Baskerville",size:72))
                    Text(host.names[1][guess[1]]+"   ◆   "+host.names[2][guess[2]]).font(.custom("Baskerville",size:44)).foregroundStyle(gold)
                }
            }else if let event=b.event,event.kind=="clue",event.index>=6,host.cast.indices.contains(event.index-6) {
                let index=event.index-6
                let person=host.cast[index]
                Color.black.opacity(0.78)
                HStack(spacing:56){
                    if let image=host.portrait(index){
                        Image(uiImage:image).resizable().scaledToFill().frame(width:386,height:435).clipped()
                            .padding(12).background(ivory).shadow(radius:25).rotationEffect(.degrees(-3))
                    }
                    VStack(alignment:.leading,spacing:20){
                        Text("INTERVIEW  ◆  "+String(format:"%02d",index+1)).tracking(4)
                            .font(.system(size:26,weight:.semibold)).foregroundStyle(gold)
                        Text(person[0]).font(.custom("Baskerville",size:75)).lineLimit(1).minimumScaleFactor(0.6)
                        Text(person[1]).font(.system(size:30)).foregroundStyle(gold)
                        Divider().background(gold)
                        Text(event.question ?? "").font(.system(size:26,weight:.medium)).foregroundStyle(gold)
                        Text("“"+(event.reply ?? person[3])+"”").font(.custom("Baskerville-Italic",size:36)).fixedSize(horizontal:false,vertical:true)
                        Text("Added to every evidence wall").font(.system(size:23)).foregroundStyle(gold)
                    }.frame(maxWidth:510,alignment:.leading)
                }.padding(52).transition(.opacity).id(event.seq)
            }else if let card=b.chance, b.event==nil {
                VStack(spacing:16){
                    Text("◆   CHANCE   ◆    ROUND "+String(b.lap)).tracking(4).font(.system(size:23,weight:.bold))
                    Text(card.title).font(.custom("Baskerville",size:65))
                    Divider().background(Color.black)
                    Text(card.detail).font(.custom("Baskerville",size:35)).multilineTextAlignment(.center).fixedSize(horizontal:false,vertical:true)
                }.padding(42).frame(width:680).foregroundStyle(Color(red:0.14,green:0.09,blue:0.07))
                    .background(LinearGradient(colors:[ivory,gold],startPoint:.topLeading,endPoint:.bottomTrailing))
                    .overlay(Rectangle().stroke(.black.opacity(0.65),lineWidth:2).padding(10))
                    .shadow(color:.black,radius:28,y:22).rotationEffect(.degrees(-2))
                    .transition(.scale(scale:0.85).combined(with:.opacity))
            }else if !host.message.isEmpty{
                VStack{Spacer()
                    Text(host.message).font(.custom("Baskerville-Italic",size:36)).padding(18).background(.black.opacity(0.85))
                }
            }
        }.frame(maxWidth:.infinity,maxHeight:.infinity).clipped()
        .animation(.easeInOut(duration:0.4),value:b.event?.seq)
        .animation(.easeInOut(duration:0.45),value:b.chance)
    }
    private var invite:some View{
        HStack(spacing:54){
            VStack(spacing:20){
                if let qr=host.qr{
                    Image(uiImage:qr).interpolation(.none).resizable().frame(width:416,height:416).padding(46).background(.white)
                }else{ProgressView().frame(width:508,height:508)}
                Text(host.url).font(.system(size:22,design:.monospaced)).minimumScaleFactor(0.65).lineLimit(1)
            }.frame(width:544)
            VStack(alignment:.leading,spacing:26){
                Text("TABLE  ·  "+b.code).font(.system(size:26,weight:.medium)).tracking(4).foregroundStyle(gold)
                Text("Scan to join").font(.custom("Baskerville",size:70))
                Text("Connect to the same network as this Apple TV. Scan the code with your phone camera and choose a detective name.").font(.system(size:33))
                Text("2–6 players  ◆  No phone app needed").font(.system(size:24)).foregroundStyle(gold)
            }
        }.frame(maxWidth:.infinity,maxHeight:.infinity).padding(40).background(.black.opacity(0.5))
    }
    private var verdict:some View{
        VStack(spacing:32){
            Text("CASE CLOSED").foregroundStyle(gold).tracking(6)
            if let name=b.result?.name,let winner=b.players.first(where:{$0.name==name}){
                detectivePhoto(winner,size:256)
            }
            Text(b.result.map{$0.name+" solved it"} ?? "The killer escaped").font(.custom("Baskerville",size:70))
            if let a=b.answer{Text(a.joined(separator:"   ◆   ")).font(.custom("Baskerville",size:43)).foregroundStyle(gold)}
        }.multilineTextAlignment(.center).frame(maxWidth:.infinity,maxHeight:.infinity).background(.black.opacity(0.7))
    }
}
@main struct AlibiApp:App{
    var body:some Scene{WindowGroup{TVScreen()}}
}

private extension View {
    func turnHighlight(_ current:Bool) -> some View {
        self.background(gold.opacity(current ? 0.18:0))
            .overlay(Rectangle().strokeBorder(gold.opacity(current ? 1:0),lineWidth:3))
            .accessibilityElement(children:.combine)
            .accessibilityAddTraits(current ? .isSelected:[])
    }
}
