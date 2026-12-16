import Foundation
@main struct Check {
    static func main() {
        var grid = Navigation()
        grid.move("left")
        assert(grid.index == 0)
        for _ in 0..<6 { grid.move("right") }
        assert(grid.index == 4)
        grid.move("down")
        assert(grid.index == 7)
        grid.move("up")
        assert(grid.index == 4)
        grid.move("down")
        grid.move("left")
        grid.move("up")
        assert(grid.index == 2)
    }
}
