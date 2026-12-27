// macOS Vision 한국어+영어 OCR, 큰 포스터용 축소·확대·타일링 버전.
// 사용: ocr_tile_bin 이미지경로...  -> JSON 배열(stdout). 줄마다 정규화 좌표(x0,y0,x1,y1; 원점은 왼쪽 아래)와 신뢰도.
//   가로 > 2400px 이면 2400px로 줄이고, 가로 < 1100px 이면 최대 2배까지 키운 뒤,
//   세로가 1800px 를 넘으면 240px 겹치게 잘라서 타일마다 인식한다. 겹침 구간 중복 제거는 engine/ocr_images.py 가 한다.
// 컴파일: swiftc -O ocr_tile.swift -o ocr_tile_bin   (engine/ocr_images.py 가 자동으로 한다)
// 주의: 샌드박스 안(에이전트 실행 환경)에서는 Vision 요청이 모두 "Failed to create CVPixelBuffer"로 실패한다. 맥 로그인 세션에서 실행할 것.
import Foundation
import Vision
import ImageIO
import CoreGraphics

let TILE_H = 1800.0, OVERLAP = 240.0, MAX_W = 2400.0, MIN_W = 1100.0

func loadImage(_ path: String) -> CGImage? {
    guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil) else { return nil }
    return CGImageSourceCreateImageAtIndex(src, 0, nil)
}

func recognize(_ cg: CGImage) throws -> [VNRecognizedTextObservation] {
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.recognitionLanguages = ["ko-KR", "en-US"]
    req.usesLanguageCorrection = true
    if #available(macOS 13.0, *) { req.revision = VNRecognizeTextRequestRevision3 }
    try VNImageRequestHandler(cgImage: cg, options: [:]).perform([req])
    return req.results ?? []
}

func run(path: String) -> [String: Any] {
    guard let cg = loadImage(path) else { return ["path": path, "error": "load"] }
    let w0 = Double(cg.width), h0 = Double(cg.height)
    var s = 1.0
    if w0 > MAX_W { s = MAX_W / w0 } else if w0 < MIN_W { s = min(2.0, MIN_W / w0) }
    let W = Int((w0 * s).rounded()), H = Int((h0 * s).rounded())
    var tiles: [(Int, Int)] = []
    if Double(H) <= TILE_H * 1.25 { tiles = [(0, H)] } else {
        var y = 0
        while y < H {
            let y1 = min(H, y + Int(TILE_H))
            tiles.append((y, y1))
            if y1 >= H { break }
            y = y1 - Int(OVERLAP)
        }
    }
    var lines: [[String: Any]] = []
    let cs = CGColorSpaceCreateDeviceRGB()
    for (t0, t1) in tiles {
        let th = t1 - t0
        guard let ctx = CGContext(data: nil, width: W, height: th, bitsPerComponent: 8, bytesPerRow: 0, space: cs,
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return ["path": path, "error": "ctx"] }
        ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
        ctx.fill(CGRect(x: 0, y: 0, width: W, height: th))
        ctx.interpolationQuality = .high
        // CGContext 원점은 왼쪽 아래: 전체 이미지(높이 H)를 타일 안에서 위로 (H - t1)만큼 밀어 그린다
        ctx.draw(cg, in: CGRect(x: 0, y: -(H - t1), width: W, height: H))
        guard let tile = ctx.makeImage() else { return ["path": path, "error": "tile"] }
        do {
            for o in try recognize(tile) {
                guard let c = o.topCandidates(1).first else { continue }
                let b = o.boundingBox
                let topPx = Double(t0) + (1 - (b.origin.y + b.size.height)) * Double(th)
                let botPx = Double(t0) + (1 - b.origin.y) * Double(th)
                lines.append(["t": c.string, "c": Double(c.confidence), "x0": Double(b.origin.x), "x1": Double(b.origin.x + b.size.width),
                              "y1": 1 - topPx / Double(H), "y0": 1 - botPx / Double(H)])
            }
        } catch { return ["path": path, "error": "\(error)"] }
    }
    return ["path": path, "w": Int(w0), "h": Int(h0), "scale": s, "tiles": tiles.count, "lines": lines]
}

var out: [[String: Any]] = []
for p in CommandLine.arguments.dropFirst() { out.append(run(path: p)) }
let data = try! JSONSerialization.data(withJSONObject: out, options: [])
FileHandle.standardOutput.write(data)
