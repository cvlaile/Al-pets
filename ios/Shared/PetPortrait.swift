import ImageIO
import SwiftUI
import UIKit

struct PetPortrait: View {
    let image: UIImage?

    init(profile: PetProfile?, pose: PetPose, maxPixels: Int = 424) {
        let file = profile?.frame(for: pose)
        image = file.flatMap { Self.loadImage(file: $0, maxPixels: maxPixels) }
    }

    static func loadImage(file: String, maxPixels: Int) -> UIImage? {
        let source: CGImageSource?
        if file == CompanionStore.photoFilename {
            source = CompanionStore.readPhoto().flatMap { CGImageSourceCreateWithData($0.png as CFData, nil) }
        } else {
            source = Bundle.main.url(forResource: file, withExtension: nil)
                .flatMap { CGImageSourceCreateWithURL($0 as CFURL, nil) }
        }
        guard let source,
              let picture = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceThumbnailMaxPixelSize: maxPixels
              ] as CFDictionary)
        else {
            return nil
        }
        return UIImage(cgImage: picture)
    }

    var body: some View {
        if let image {
            Image(uiImage: image).resizable().scaledToFit().accessibilityHidden(true)
        } else {
            Text("宠物素材不可用").font(.caption)
        }
    }
}
