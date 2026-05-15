from mazegen import MazeGenerator

def main() -> None:
    maze = MazeGenerator(
        width=20,
        height=15,
        seed=42,
        entry=(0, 0),
        exit_pos=(19, 14),
        perfect=True,
        include_42=True,
        algorithm="DFS",
    )

    maze.generate()

    print("Grid:")
    print(maze.grid)

    print("Path:")
    print(maze.path)

    print("Cells of 42 pattern:")
    print(maze.cells_42)

if __name__ == "__main__":
    main()