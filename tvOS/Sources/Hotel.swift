import SwiftUI
import SceneKit

// The offline exporter packs the hotel followed by six miniature detectives.
private struct Models {
    let data: Data
    private var offset=0
    init(){ data=(try? Data(contentsOf:asset("Hotel.bin"), options:.mappedIfSafe)) ?? Data() }
    mutating func read(hotel:Bool=false) -> SCNNode {
        guard offset+8<=data.count else {return SCNNode()}
        func integer(_ index:Int)->Int {data.withUnsafeBytes{Int($0.loadUnaligned(fromByteOffset:index,as:UInt32.self))}}
        let vertices=integer(offset),indices=integer(offset+4)
        offset+=8
        let vertexData=data.subdata(in:offset..<(offset+vertices*44))
        offset+=vertices*44
        let indexData=data.subdata(in:offset..<(offset+indices*4))
        offset+=indices*4
        var sources:[SCNGeometrySource]=[SCNGeometrySource.Semantic.vertex,.normal,.color].enumerated().map { i,semantic in
            SCNGeometrySource(data:vertexData,semantic:semantic,vectorCount:vertices,usesFloatComponents:true,componentsPerVector:3,bytesPerComponent:4,dataOffset:12*i,dataStride:44)
        }
        if hotel {
            sources.append(SCNGeometrySource(data:vertexData,semantic:.texcoord,vectorCount:vertices,usesFloatComponents:true,componentsPerVector:2,bytesPerComponent:4,dataOffset:36,dataStride:44))
        }
        let element=SCNGeometryElement(data:indexData,primitiveType:.triangles,primitiveCount:indices/3,bytesPerIndex:4)
        let model=SCNGeometry(sources:sources,elements:[element])
        let material=SCNMaterial()
        if hotel {
            material.lightingModel = .constant
            material.diffuse.contents=UIImage(contentsOfFile:asset("Hotel.png").path)
            material.diffuse.minificationFilter = .linear
            material.diffuse.magnificationFilter = .linear
            material.diffuse.mipFilter = .none
            material.diffuse.wrapS = .clamp
            material.diffuse.wrapT = .clamp
        }else{
            material.lightingModel = .blinn
            material.diffuse.contents=UIColor.white
            material.specular.contents=UIColor(white:0.2,alpha:1)
            material.shininess=0.52
        }
        model.materials=[material]
        return SCNNode(geometry:model)
    }
}

struct Hotel: UIViewRepresentable {
    let board: Board
    class Layout {
        var pawns=[SCNNode]()
        var last=[Board.Player]()
        var camera=SCNNode()
        var focused:Int?
    }
    func makeCoordinator()->Layout {Layout()}
    // Small soft light sources are added after the opaque set. Depth testing
    // hides them behind walls and keeps the miniature's silhouette readable.
    private func glowImage(cool:Bool=false,shadow:Bool=false)->UIImage {
        let fmt=UIGraphicsImageRendererFormat()
        fmt.scale=1
        let paint=UIGraphicsImageRenderer(size:CGSize(width:128,height:128),format:fmt)
        return paint.image { image in
            let color=shadow ? UIColor.black : cool ? UIColor(red:0.60,green:0.75,blue:0.96,alpha:1)
                                                   : UIColor(red:1,green:0.76,blue:0.42,alpha:1)
            let stops:[CGFloat]=shadow ? [0.95,0.93,0.70,0.28,0] : [0.78,0.43,0.16,0.048,0]
            let colors=stops.map{color.withAlphaComponent($0).cgColor} as CFArray
            if let gradient=CGGradient(colorsSpace:CGColorSpaceCreateDeviceRGB(),colors:colors,locations:[0,0.12,0.32,0.59,1]){
                let center=CGPoint(x:64,y:64)
                image.cgContext.drawRadialGradient(gradient,startCenter:center,startRadius:0,endCenter:center,endRadius:64,options:[])
            }
        }
    }
    private func softPlane(_ texture:UIImage, width:CGFloat,height:CGFloat,shadow:Bool=false)->SCNNode {
        let geometry=SCNPlane(width:width,height:height)
        let material=SCNMaterial()
        material.lightingModel = .constant
        material.diffuse.contents=texture
        material.blendMode=shadow ? .alpha : .add
        material.writesToDepthBuffer=false
        material.isDoubleSided=true
        geometry.materials=[material]
        let node=SCNNode(geometry:geometry)
        node.castsShadow=false
        node.renderingOrder=shadow ? 1:2
        return node
    }
    private func addPracticalLights(_ root:SCNNode) {
        guard let data=try? Data(contentsOf:asset("Lamps.json")),
              let lamps=try? JSONDecoder().decode([[Float]].self,from:data) else{return}
        let warm=glowImage(),cold=glowImage(cool:true)
        for lamp in lamps where lamp.count==6 {
            let width=CGFloat(lamp[3])
            let node=softPlane(lamp[5]>0 ? cold:warm,width:width,height:width)
            node.position=SCNVector3(lamp[0],lamp[1],lamp[2])
            node.constraints=[SCNBillboardConstraint()]
            node.opacity=CGFloat(lamp[4])*0.67
            root.addChildNode(node)
        }
    }
    func makeUIView(context:Context)->SCNView {
        let view=SCNView()
        view.backgroundColor = .clear
        view.isOpaque=false
        view.antialiasingMode = .multisampling4X
        view.preferredFramesPerSecond=30
        let scene=SCNScene()
        let root=scene.rootNode
        var kit=Models()
        root.addChildNode(kit.read(hotel:true))
        addPracticalLights(root)
        let contact=glowImage(shadow:true)
        for _ in 0..<6 {
            let piece=kit.read()
            piece.eulerAngles.y=0.57
            let occlusion=softPlane(contact,width:1.75,height:1.22,shadow:true)
            occlusion.eulerAngles.x = -.pi/2
            occlusion.position=SCNVector3(0,0.003,0.1)
            piece.addChildNode(occlusion)
            piece.isHidden=true
            root.addChildNode(piece);context.coordinator.pawns.append(piece)
        }
        let camera=SCNNode()
        camera.camera=SCNCamera()
        camera.position=SCNVector3(9.8,25.9,32.4)
        camera.look(at:SCNVector3(0,0.2,0))
        camera.camera?.fieldOfView=29
        camera.camera?.zFar=110
        camera.camera?.wantsHDR=true
        camera.camera?.wantsExposureAdaptation=false
        camera.camera?.bloomIntensity=0.32
        camera.camera?.bloomThreshold=0.85
        camera.camera?.bloomBlurRadius=9
        root.addChildNode(camera)
        view.pointOfView=camera
        context.coordinator.camera=camera
        func light(_ kind:SCNLight.LightType,_ power:CGFloat,_ color:UIColor,_ x:Float,_ y:Float,_ z:Float)->SCNLight{
            let lamp=SCNLight();lamp.type=kind;lamp.intensity=power;lamp.color=color
            let node=SCNNode();node.light=lamp;node.position=SCNVector3(x,y,z)
            node.look(at:SCNVector3(0,0,0));root.addChildNode(node)
            return lamp
        }
        // The static set carries its own light and shadows. Only the six
        // moving tokens need dynamic lights and specular highlights.
        _=light(.directional,1280,UIColor(red:0.76,green:0.88,blue:1,alpha:1),-23,14,-26)
        _=light(.ambient,340,UIColor(white:0.86,alpha:1),0,1,0)
        _=light(.directional,640,UIColor(red:1,green:0.87,blue:0.72,alpha:1),-5,10,12)
        view.scene=scene
        return view
    }
    func updateUIView(_ uiView:SCNView,context:Context){
        let coord=context.coordinator
        let room=board.event.flatMap { event -> Int? in
            event.kind=="clue" && (0..<6).contains(event.index) ? event.index : nil
        }
        if coord.focused != room {
            coord.focused=room
            // Dolly along the viewing axis so the walls stay in perspective.
            var target=SCNVector3(9.8,25.9,32.4)
            if let room {
                let x=Float(room%3)*8-8
                let z:Float=room<3 ? -3.6:3.8
                target=SCNVector3(x+4.6,12.85,z+15.2)
            }
            let dolly=SCNAction.move(to:target,duration:UIAccessibility.isReduceMotionEnabled ? 0:1.15)
            dolly.timingMode = .easeInEaseOut
            coord.camera.runAction(dolly,forKey:"investigate")
        }
        guard coord.last != board.players else{return}
        coord.last=board.players
        for (i,pawn) in coord.pawns.enumerated(){
            guard i<board.players.count,!board.players[i].failed else{pawn.isHidden=true;continue}
            let player=board.players[i],room=player.room
            let others=board.players.filter{$0.room==room && !$0.failed}
            let slot=Float(others.firstIndex(of:player) ?? 0)-Float(others.count-1)*0.5
            let depth:[Float]=[-1.42,-0.50,-1.37,5.85,3.55,4.76]
            let target=SCNVector3(Float(room%3)*8-8+slot*1.03,0.05,depth[room])
            let fresh=pawn.isHidden
            pawn.isHidden=false
            pawn.opacity=player.online ? 1:0.4
            if fresh{pawn.position=target}
            else if pawn.position.x != target.x || pawn.position.z != target.z {
                pawn.runAction(.sequence([.moveBy(x:0,y:2.55,z:0,duration:0.15),.move(to:SCNVector3(target.x,2.6,target.z),duration:0.45),.move(to:target,duration:0.2)]),forKey:"move")
            }
        }
    }
}
