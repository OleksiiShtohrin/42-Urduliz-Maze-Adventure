from mazegen import MazeGenerator
from mazegen.renderer import render_maze

maze = MazeGenerator(width=20, height=15, seed=895944399, perfect=False)
maze.generate()

print(
    render_maze(
        maze.grid,
        maze.width,
        maze.height,
        maze.entry,
        maze.exit_pos,
        path=maze.path,
        cells_42=maze.cells_42,
        show_path=True,
        color=False,
        color_42=False,
    )
)
