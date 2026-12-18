import Foundation
import JavaScriptCore
import Network
import Darwin
import Security
import UIKit
import ImageIO

func asset(_ name: String) -> URL {
    Bundle.main.resourceURL!.appendingPathComponent("GameData").appendingPathComponent(name)
}

struct Board: Decodable, Equatable {
    struct Player: Decodable, Identifiable, Equatable {
        let id, name: String
        let online, failed, portrait: Bool
        let room, count: Int
    }
    struct Result: Decodable, Equatable { let name: String; let count: Int }
    struct Event: Decodable, Equatable { let name, kind: String; let seq, index: Int; let question, reply: String?; let take:Int?; let guess:[Int]? }
    struct Chance:Decodable,Equatable {let id,title,detail:String}
    var chance:Chance?
    var lap=1
    var turn: String?
    var ply = 0
    var acted = false
    var phase = "loading"
    var code = ""
    var players: [Player] = []
    var result: Result?
    var answer: [String]?
    var event: Event?
    var number = 1
}

// Provision once via a private Xcode launch environment. No credentials in GameData.
private enum PortraitStudio {
    static func credential() -> String? {
        let item:[String:Any]=[kSecClass as String:kSecClassGenericPassword,
                               kSecAttrService as String:"se.brattoo.TheLastAlibi.portraits",
                               kSecAttrAccount as String:"openrouter"]
        #if DEBUG
        if let key=ProcessInfo.processInfo.environment["OPENROUTER_API_KEY"],key.hasPrefix("sk-or-") {
            var entry=item
            entry[kSecAttrAccessible as String]=kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            entry[kSecValueData as String]=Data(key.utf8)
            var status=SecItemAdd(entry as CFDictionary,nil)
            if status==errSecDuplicateItem {
                status=SecItemUpdate(item as CFDictionary,[kSecValueData as String:Data(key.utf8)] as CFDictionary)
            }
            print(status==errSecSuccess ? "Portrait studio provisioned":"Portrait keychain unavailable")
        }
        #endif
        var query=item
        query[kSecReturnData as String]=true
        var value:CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary,&value)==errSecSuccess,let data=value as? Data else{return nil}
        return String(data:data,encoding:.utf8)
    }
    static let session=URLSession(configuration:.ephemeral)
    static func develop(_ payload:Data, key:String, completion:@escaping(Data)->Void) {
        var request=URLRequest(url:URL(string:"https://openrouter.ai/api/v1/chat/completions")!)
        request.httpMethod="POST"
        request.timeoutInterval=90
        request.setValue("Bearer "+key,forHTTPHeaderField:"Authorization")
        request.setValue("application/json",forHTTPHeaderField:"Content-Type")
        request.httpBody=payload
        session.dataTask(with:request){ data,response,error in
            let status=(response as? HTTPURLResponse)?.statusCode ?? 0
            #if DEBUG
            print("Portrait response HTTP",status,"bytes",data?.count ?? 0,"network",(error as NSError?)?.code ?? 0)
            #endif
            guard status==200,
                  let data,data.count<12000000,
                  let json=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
                  let choices=json["choices"] as? [[String:Any]],
                  let message=choices.first?["message"] as? [String:Any],
                  let images=message["images"] as? [[String:Any]],
                  let image=images.first?["image_url"] as? [String:Any],
                  let url=image["url"] as? String,
                  ["png","jpeg","webp"].contains(where:{url.hasPrefix("data:image/"+$0+";base64,")}),
                  let result=try? JSONSerialization.data(withJSONObject:["image":url],options:.withoutEscapingSlashes)
            else {
                let message:String
                switch status {
                case 0: message="The TV could not reach OpenRouter. Check the TV’s internet connection."
                case 401,403: message="OpenRouter declined access. Check the host’s API key and permissions."
                case 402: message="The host needs more OpenRouter credits."
                case 429: message="The studio is busy. Please try later."
                case 200: message="No portrait returned. Try a clear photo of just one face."
                default: message="Portrait unavailable (HTTP \(status)). You can still join."
                }
                completion((try? JSONSerialization.data(withJSONObject:["error":message])) ?? Data())
                return
            }
            completion(result)
        }.resume()
    }
}

final class TableServer {
    private let studioKey=PortraitStudio.credential()
    private var portraits=[String:UIImage]()
    private func jpeg(_ id:String)->Data? {
        guard id.count==36,UUID(uuidString:id) != nil,
              let base64=context.objectForKeyedSubscript("portrait")?.call(withArguments:[id])?.toString(),
              !base64.isEmpty else{return nil}
        return Data(base64Encoded:base64)
    }
    func photo(_ id:String)->UIImage? {
        if let cached=portraits[id]{return cached}
        guard let data=jpeg(id),let src=CGImageSourceCreateWithData(data as CFData,nil),
              let image=CGImageSourceCreateThumbnailAtIndex(src,0,
              [kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceThumbnailMaxPixelSize:256] as CFDictionary)
        else{return nil}
        let result=UIImage(cgImage:image)
        portraits[id]=result
        return result
    }
    private let context = JSContext()!
    private var listener: NWListener?
    private var files = [String:Data]()
    var failure: ((String)->Void)?
    var started: ((UInt16)->Void)?
    private let mime = ["phone.html":"text/html; charset=utf-8", "data.js":"text/javascript",
                        "phone.js":"text/javascript", "style.css":"text/css", "icon.svg":"image/svg+xml",
                        "art/weapons.png":"image/png", "art/rooms.png":"image/png",
                        "art/cast.png":"image/png", "art/city.png":"image/png"]
    init() {
        let uuid: @convention(block) () -> String = { UUID().uuidString }
        let random: @convention(block) (Int32) -> Int32 = { Int32.random(in: 0..<$0) }
        context.setObject(uuid, forKeyedSubscript:"randomUUID" as NSString)
        context.setObject(random, forKeyedSubscript:"randomInt" as NSString)
        context.exceptionHandler = { _,exception in print("Table error",exception?.toString() ?? "") }
        if let source=try? String(contentsOf:asset("Engine.txt"),encoding:.utf8){
            context.evaluateScript(source)
        }
    }
    func state() -> Board? {
        guard let status = context.objectForKeyedSubscript("status")?.call(withArguments:[])?.toString() else { return nil }
        let board=try? JSONDecoder().decode(Board.self,from:Data(status.utf8))
        if let board { portraits=portraits.filter { id,_ in board.players.contains{$0.id==id} } }
        return board
    }
    func command(_ action:String) {
        context.objectForKeyedSubscript("command")?.call(withArguments:[action])
    }
    func start() {
        do {
            listener?.cancel()
            // The browser keys localStorage by scheme, host AND port.
            // Keep the origin stable while the invitation code rotates.
            let parameters = NWParameters.tcp
            parameters.allowLocalEndpointReuse = true
            let service = try NWListener(using:parameters,on:4186)
            listener=service
            service.stateUpdateHandler = { [weak self,weak service] status in
                switch status {
                case .ready: if let port=service?.port {self?.started?(port.rawValue)}
                case .failed(let err): self?.failure?(err.localizedDescription)
                default:break
                }
            }
            service.newConnectionHandler = { [weak self] connection in
                connection.start(queue:.main)
                let timeout=DispatchWorkItem { [weak connection] in connection?.cancel() }
                DispatchQueue.main.asyncAfter(deadline:.now()+12,execute:timeout)
                self?.receive(connection,Data(),timeout)
            }
            service.start(queue:.main)
        }catch {failure?(error.localizedDescription)}
    }
    private func expireStudioRequest(_ connection:NWConnection) {
        DispatchQueue.main.asyncAfter(deadline:.now()+105){ [weak connection] in connection?.cancel() }
    }
    private func receive(_ connection:NWConnection,_ bytes:Data,_ timeout:DispatchWorkItem) {
        connection.receive(minimumIncompleteLength:1,maximumLength:8192){ [weak self] data,_,complete,error in
            guard let self,let data,error==nil,!data.isEmpty,bytes.count+data.count<=198384 else {
                connection.cancel();return
            }
            let request=bytes+data
            let more = {
                if complete {connection.cancel()} else {self.receive(connection,request,timeout)}
            }
            guard let separator=request.range(of:Data("\r\n\r\n".utf8)) else {
                if request.count>16384 {connection.cancel()}else{more()}
                return
            }
            guard separator.upperBound<=16384 else {connection.cancel();return}
            let lines=String(decoding:request[..<separator.lowerBound],as:UTF8.self).components(separatedBy:"\r\n")
            let components=lines[0].split(separator:" ")
            guard components.count==3 else {connection.cancel();return}
            let route=String(components[1].prefix(while:{$0 != "?"}).dropFirst())
            func reply(_ data:Data,_ type:String,_ status:String="200 OK"){
                let head="HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(data.count)\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n"
                connection.send(content:Data(head.utf8)+data,completion:.contentProcessed{ _ in connection.cancel() })
            }
            if components[0]=="GET",let type=self.mime[route.isEmpty ? "phone.html" : route] {
                let key=route.isEmpty ? "phone.html":route
                if self.files[key]==nil {self.files[key]=try? Data(contentsOf:asset((key as NSString).lastPathComponent))}
                if let body=self.files[key] {reply(body,type);return}
            }
            if components[0]=="GET",route.hasPrefix("portraits/"),route.hasSuffix(".jpg"),
               let image=self.jpeg(String(route.dropFirst(10).dropLast(4))) {
                reply(image,"image/jpeg");return
            }
            if components[0]=="POST",route=="party" || route=="portrait" {
                func header(_ key:String)->String? {
                    lines.first{$0.lowercased().hasPrefix(key+":")}?.dropFirst(key.count+1).trimmingCharacters(in:.whitespaces)
                }
                guard let length=Int(header("content-length") ?? ""), (1...(route=="portrait" ? 182000 : 36000)).contains(length),
                      header("content-type")?.hasPrefix("application/json")==true,
                      header("origin")==nil || header("origin")=="http://"+(header("host") ?? "") else {
                    reply(Data(),"text/plain","400 Bad Request");return
                }
                let body=request[separator.upperBound...]
                if body.count<length {more();return}
                let json=String(decoding:body.prefix(length),as:UTF8.self)
                if route=="portrait" {
                    guard let key=self.studioKey else {
                        reply(Data(#"{"error":"Portrait studio is offline. You can still join."}"#.utf8),"application/json");return
                    }
                    guard let prepared=self.context.objectForKeyedSubscript("preparePortrait")?.call(withArguments:[json]),
                          prepared.isString,let payload=prepared.toString() else {
                        reply(Data(),"text/plain","400 Bad Request");return
                    }
                    if payload.hasPrefix(#"{"error":"#) {reply(Data(payload.utf8),"application/json");return}
                    timeout.cancel()
                    self.expireStudioRequest(connection)
                    PortraitStudio.develop(Data(payload.utf8),key:key){reply($0,"application/json")}
                    return
                }
                if let answer=self.context.objectForKeyedSubscript("handle")?.call(withArguments:[json])?.toString(){
                    reply(Data(answer.utf8),"application/json");return
                }
            }
            reply(Data(),"text/plain","404 Not Found")
        }
    }
    static func address()->String? {
        var list: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&list)==0,let first=list else {return nil}
        defer {freeifaddrs(list)}
        for ptr in sequence(first:first,next:{$0.pointee.ifa_next}) {
            let item=ptr.pointee
            guard let addr=item.ifa_addr,addr.pointee.sa_family==AF_INET,
                  String(cString:item.ifa_name).hasPrefix("en"),
                  item.ifa_flags & UInt32(IFF_UP) != 0 else {continue}
            var host=[CChar](repeating:0,count:Int(NI_MAXHOST))
            if getnameinfo(addr,socklen_t(addr.pointee.sa_len),&host,socklen_t(host.count),nil,0,NI_NUMERICHOST)==0 {
                let ip=String(cString:host)
                if !ip.hasPrefix("169.254.") {return ip}
            }
        }
        return nil
    }
}
