import AppKit
import SwiftUI
import CoreImage.CIFilterBuiltins
import Carbon.HIToolbox

final class TVWindow: NSWindow {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}

@MainActor final class TV: NSObject, NSApplicationDelegate, ObservableObject {
    @Published var nav = Navigation()
    @Published var pairing = false {
        didSet {
            guard pairing != oldValue else { return }
            ticket = ""
            paired = false
            if !address.isEmpty { send(["pair":pairing ? "start" : "cancel"]) }
        }
    }
    @Published var paired = false
    @Published var ticket = ""
    @Published var pin = ""
    @Published var expiry = Date.distantPast
    @Published var lake = UserDefaults.standard.bool(forKey: "lake")
    @Published var address = ""
    @Published var message = ""
    var window: TVWindow!
    var socket: URLSessionWebSocketTask?
    var hotkey: EventHotKeyRef?
    var inBrowser = false
    var pending = false
    let keyURL = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/LivingRoomRemote/pair.key")
    var code: String { (try? String(contentsOf: keyURL, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines)) ?? "" }

    func applicationDidFinishLaunching(_ notification: Notification) {
        window = TVWindow(contentRect: NSScreen.main!.frame, styleMask: [.borderless], backing: .buffered, defer: false)
        window.collectionBehavior = [.moveToActiveSpace,.fullScreenAuxiliary]
        window.contentView = NSHostingView(rootView: Home(tv: self))
        window.backgroundColor = .black
        window.isReleasedWhenClosed = false
        NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] e in
            guard !e.modifierFlags.contains(.command),
                  let key = [123:"left",124:"right",125:"down",126:"up",36:"select",76:"select",49:"select",53:"return",51:"return",115:"home"][Int(e.keyCode)] else {return e}
            if !e.isARepeat || !["select","return"].contains(key) { self?.input(key) }
            return nil
        }
        var type = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _,_,_ in
            DispatchQueue.main.async { (NSApp.delegate as? TV)?.input("home") }
            return noErr
        }, 1, &type, nil, nil)
        RegisterEventHotKey(UInt32(kVK_ANSI_M), UInt32(cmdKey | shiftKey), EventHotKeyID(signature: 0x4d545620,id: 1), GetApplicationEventTarget(), 0, &hotkey)
        home()
        Task { await connect() }
    }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        input("home")
        return true
    }
    func home() {
        inBrowser = false
        pending = false
        pairing = false
        message = ""
        NSApp.activate(ignoringOtherApps: true)
        if let screen = window.screen ?? NSScreen.main { window.setFrame(screen.frame, display: true) }
        window.makeKeyAndOrderFront(nil)
        NSApp.presentationOptions = [.autoHideDock,.autoHideMenuBar]
    }
    func leave() {
        NSApp.presentationOptions = []
        window.orderOut(nil)
    }
    func connect() async {
        while !Task.isCancelled {
            var req = URLRequest(url: URL(string:"ws://127.0.0.1:17838")!)
            req.setValue("Bearer "+code, forHTTPHeaderField:"Authorization")
            let task = URLSession.shared.webSocketTask(with:req)
            socket = task
            task.resume()
            do {
                while case let .string(text) = try await task.receive() {
                    guard let data = try JSONSerialization.jsonObject(with:Data(text.utf8)) as? [String:Any] else {continue}
                    if let url = data["address"] as? String {
                        address = url
                        if pairing && !paired { send(["pair":"start"]) }
                    }
                    if pairing, let pair = data["pairing"] as? [String:Any],
                       let value = pair["ticket"] as? String, let number = pair["pin"] as? String,
                       let expires = pair["expires"] as? Double {
                        pin = number
                        expiry = Date(timeIntervalSince1970: expires / 1000)
                        ticket = value
                    }
                    if pairing && data["paired"] as? Bool == true {
                        ticket = ""
                        paired = true
                    }
                    if let key = data["key"] as? String { input(key) }
                    if data["opened"] != nil && pending {
                        pending = false
                        inBrowser = true
                        leave()
                    }
                    if let error = data["error"] as? String { pending = false; message = error }
                }
            } catch {
                ticket = ""
                address = ""
                if pending { message = "遥控服务连接中断"; pending = false }
            }
            task.cancel(with:.goingAway,reason:nil)
            try? await Task.sleep(for:.seconds(2))
        }
    }
    func send(_ body: [String:String]) {
        guard let socket, !address.isEmpty else { message = "遥控服务未连接"; pending = false; return }
        Task {
            do { try await socket.send(.data(JSONEncoder().encode(body))) }
            catch { pending = false; message = "连接中断，请重试" }
        }
    }
    func input(_ key: String) {
        if key == "home" {
            if inBrowser { send(["key":"home"]) }
            home()
        } else if inBrowser {
            send(["key":key])
        } else if pairing {
            if ["return","select"].contains(key) { pairing = false }
        } else if key == "return" {
            if !message.isEmpty { message = ""; pending = false }
            else { leave(); NSApp.hide(nil) }
        } else if key == "select" { choose(nav.index) }
        else { nav.move(key); message = "" }
    }
    func choose(_ i: Int) {
        guard !pending else { return }
        nav.focus(i)
        message = ""
        switch i {
        case 0...2:
            let url = ["https://www.netflix.com/browse","https://www.bilibili.com/","https://www.youtube.com/"][i]
            pending = true
            message = "正在打开 " + Home.names[i]
            send(["url":url])
        case 3,4:
            let path = i == 3 ? "/System/Applications/TV.app" : "/System/Applications/Music.app"
            leave()
            NSWorkspace.shared.open(URL(fileURLWithPath:path))
        case 5: pairing = true
        case 6: lake.toggle(); UserDefaults.standard.set(lake,forKey:"lake")
        default: NSApp.terminate(nil)
        }
    }
}

struct Home: View {
    @ObservedObject var tv: TV
    static let names = ["Netflix","哔哩哔哩","YouTube","Apple TV","音乐","手机遥控器","切换壁纸","退出 MacTV"]
    static let logos = ["netflix","bili","youtube"].map { NSImage(contentsOf: Bundle.main.url(forResource:$0,withExtension:"svg")!)! }
    static let photos = ["Peak","Lake"].map { NSImage(contentsOf: Bundle.main.url(forResource:$0,withExtension:"jpg")!)! }
    static let date: DateFormatter = {
        let d = DateFormatter()
        d.locale = Locale(identifier:"zh_CN")
        d.dateFormat = "M月d日  EEEE"
        return d
    }()
    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            let u = min(w / 1440, h / 850)
            ZStack {
                Image(nsImage:Self.photos[tv.lake ? 1 : 0]).resizable().scaledToFill()
                    .frame(width:w,height:h).clipped().id(tv.lake).transition(.opacity)
                LinearGradient(colors:[.black.opacity(0.35),.clear,.black.opacity(0.22),.black.opacity(0.83)],startPoint:.top,endPoint:.bottom)
                HStack(spacing:9*u) {
                    Image(systemName:"play.tv.fill")
                    Text("MacTV").fontWeight(.bold)
                    Spacer()
                    Image(systemName:tv.address.isEmpty ? "wifi.slash":"wifi").font(.system(size:21*u,weight:.medium))
                }.font(.system(size:27*u,weight:.semibold)).padding(.horizontal,64*u).position(x:w/2,y:54*u)
                TimelineView(.periodic(from:.now,by:1)) { clock in
                    VStack(spacing:0) {
                        Text(clock.date,format:.dateTime.hour(.twoDigits(amPM:.omitted)).minute(.twoDigits))
                            .font(.system(size:118*u,weight:.medium,design:.rounded)).monospacedDigit().tracking(-5*u)
                        Text(Self.date.string(from:clock.date)).font(.system(size:24*u,weight:.medium))
                    }.shadow(color:.black.opacity(0.35),radius:15*u,y:4*u)
                }.position(x:w/2,y:h*0.285)
                HStack(spacing:25*u) {
                    ForEach(0..<5) { i in tile(i,u) }
                }.position(x:w/2,y:h*0.676)
                HStack(spacing:25*u) {
                    ForEach(5..<8) { i in
                        let active = tv.nav.index == i
                        Image(systemName:["iphone.radiowaves.left.and.right","photo.on.rectangle","power"][i-5])
                            .font(.system(size:24*u,weight:.medium)).foregroundStyle(active ? Color.black : .white)
                            .frame(width:60*u,height:60*u).background(.ultraThinMaterial,in:Circle())
                            .background(active ? .white : .clear,in:Circle()).scaleEffect(active ? 1.18:1)
                            .overlay(alignment:.bottom) { caption(i,u,offset:36) }
                            .onTapGesture { tv.choose(i) }.onHover { if $0 { tv.nav.focus(i) } }
                            .accessibilityLabel(Self.names[i])
                    }
                }.position(x:w/2,y:h*0.884)
                if !tv.message.isEmpty {
                    Text(tv.message).font(.system(size:21*u)).padding().background(.black.opacity(0.77),in:Capsule()).position(x:w/2,y:h*0.49)
                }
                if tv.pairing {
                    Color.black.opacity(0.55).onTapGesture {tv.pairing = false}
                    VStack(spacing:20*u) {
                        Text("手机遥控器").font(.system(size:34*u,weight:.bold))
                        if tv.paired {
                            Image(systemName:"checkmark.circle.fill").font(.system(size:72*u)).foregroundStyle(.green)
                            Text("配对成功，可以使用手机遥控了")
                        } else if !tv.ticket.isEmpty, let qr = qrCode(tv.address + "/#pair=" + tv.ticket) {
                            Image(nsImage:qr).interpolation(.none).resizable().frame(width:218*u,height:218*u).padding(14*u).background(.white,in:RoundedRectangle(cornerRadius:16*u))
                            Text("手机连接同一局域网，扫码即可配对")
                            TimelineView(.periodic(from:.now,by:1)) { tick in
                                let seconds = max(0,Int(ceil(tv.expiry.timeIntervalSince(tick.date))))
                                Text("手动配对  \(tv.pin)    ·    \(seconds) 秒后更新")
                                    .monospacedDigit().fontWeight(.semibold)
                            }
                            Text(tv.address).foregroundStyle(.secondary)
                        } else { Text("等待本机遥控服务连接…") }
                        Text("按确定或返回关闭").foregroundStyle(.secondary)
                    }.font(.system(size:20*u)).padding(44*u).background(.regularMaterial,in:RoundedRectangle(cornerRadius:38*u))
                    .onTapGesture { tv.pairing = false }
                }
            }.foregroundStyle(.white).animation(.spring(response:0.29,dampingFraction:0.8),value:tv.nav.index)
            .animation(.easeInOut(duration:0.6),value:tv.lake)
        }.preferredColorScheme(.dark).ignoresSafeArea()
    }
    func caption(_ i:Int,_ u:CGFloat,offset:CGFloat) -> some View {
        Text(Self.names[i]).font(.system(size:20*u,weight:.medium)).fixedSize().foregroundStyle(.white)
            .shadow(radius:5).offset(y:offset*u).opacity(tv.nav.index == i ? 1:0)
    }
    func tile(_ i:Int,_ u:CGFloat) -> some View {
        let active = tv.nav.index == i
        let colors: [[Color]] = [[.init(white:0.12),.black],[Color(red:0.24,green:0.81,blue:1),Color(red:0,green:0.59,blue:0.89)],[.white,.init(white:0.92)],[.init(white:0.19),.black],[.pink,.red]]
        let shape = RoundedRectangle(cornerRadius:23*u,style:.continuous)
        return ZStack {
            shape.fill(LinearGradient(colors:colors[i],startPoint:.topLeading,endPoint:.bottomTrailing))
            if i<3 {
                Image(nsImage:Self.logos[i]).resizable().scaledToFit().frame(width:(i == 1 ? 83:163)*u)
            } else if i == 3 {
                HStack(spacing:1*u) {
                    Image(systemName:"apple.logo").font(.system(size:55*u))
                    Text("tv").font(.system(size:63*u,weight:.semibold)).tracking(-3*u)
                }
            } else { Image(systemName:"music.note").font(.system(size:73*u,weight:.semibold)) }
        }.frame(width:223*u,height:139*u)
        .overlay(shape.stroke(.white.opacity(active ? 0.98:0.18),lineWidth:(active ? 4:1)*u))
        .shadow(color:.black.opacity(active ? 0.55:0.22),radius:(active ? 20:8)*u,y:10*u)
        .scaleEffect(active ? 1.105:1).offset(y:active ? -5*u:0)
        .overlay(alignment:.bottom) {caption(i,u,offset:36)}
        .onTapGesture {tv.choose(i)}.onHover { if $0 && !tv.pairing {tv.nav.focus(i)} }
        .accessibilityLabel(Self.names[i])
    }
    func qrCode(_ text:String) -> NSImage? {
        guard !text.isEmpty else {return nil}
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        guard let output = filter.outputImage else {return nil}
        let rep = NSCIImageRep(ciImage:output.transformed(by:CGAffineTransform(scaleX:12,y:12)))
        let image = NSImage(size:rep.size)
        image.addRepresentation(rep)
        return image
    }
}

@main struct MacTV {
    @MainActor static func main() {
        let app = NSApplication.shared
        let delegate = TV()
        app.setActivationPolicy(.regular)
        app.delegate = delegate
        let menu = NSMenu()
        let item = menu.addItem(withTitle:"MacTV",action:nil,keyEquivalent:"")
        item.submenu = NSMenu()
        item.submenu?.addItem(withTitle:"退出 MacTV",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        app.mainMenu = menu
        withExtendedLifetime(delegate) { app.run() }
    }
}
