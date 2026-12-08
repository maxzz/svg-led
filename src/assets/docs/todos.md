DONE: default viewbox should be 0x0 24x24
DONE: "ctrl+shift+[" send just one level back instead of back
DONE: isolation mode
DONE: layers panel
DONE: close button in monaco does hot work for replace popup
DONE: scrapt load double svg root
DONE: lock objects and hide objects


TODO: snap to grid is not properly working
TODO: in direct select edge scale not respond to kbd modifiers
TODO: colors does not show mixed values in color swash
TODO: select by attribute. for example stroke="#fff"
TODO: add primitive tool gray (or select color) rect that matches viewbox
TODO: add primitive tool grid guides as group to export
TODO: in scraps dialog add re-order items
TODO: tweak colors for isolation mode
TODO: tweak sizes of layout rows

TODO: when object is selected the cursor in not updated to move until cursor moved and click and up returns cursor to pointer
TODO: cursor arrow for move cursor is large then for pointer

TODO: code transform dialog to convert defs to attrs and vise versa

TODO: custom cursors for edge movements and add edge rects to avoid cursor change on boundaries
TODO: rotate shape if cursor at corner with distance ~ 2px

TODO: add to editor toolbar icons? and align them
TODO: font for color text is too big and the same in popup

TBD: do something with illustrator defs for classes
TBD: monaco Ctrl+F conflicts with app Ctrl+F if focus is not on editor (maybe its OK)

## 12.07.26

TODO: [stroke-width:2px]
TODO: respect viewbox precision

drop data-locked attributes and <deactivated-style> for export, and 'format svg' checkbox; in code there is a strange menu but should have format option only
zoom in preview is weird

DONE: show viewbox frame in export dialog
TODO: export tailwind classes fill-[#fff] as fill-white and so on
TODO: update cursors for rotate and scale
TODO: corner circles for rectangle radiuses (any angles in select mode) and on path like vectorcraft does

TODO: Apply CSS class rules and unlink from class
TODO: apply classname; delete classname; apply style

TODO: Path boolean ops (panel or commands?)
TODO: cut line; add point; delete point; cursor for change style
TODO: add alter version of islands as single toolbar on top and classic hamburger on the left
TODO: arc tool
TODO: grid tool
TODO: curve tool
TODO: pencil tool
TODO: simpify tool
TODO: preserve XML comments to the next svg object
TODO: DONE: expand command
TODO: DONE: apply matrix if object with matrix transform selected
TODO: DONE: alt to select the whole path counting on compaund path
