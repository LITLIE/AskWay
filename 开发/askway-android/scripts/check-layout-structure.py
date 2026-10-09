"""Static XML component checks; this does not measure/render Android views."""
from pathlib import Path
import xml.etree.ElementTree as ET

root_dir = Path(__file__).resolve().parents[1] / "app/src/main"
android = "{http://schemas.android.com/apk/res/android}"
all_xml = list(root_dir.rglob("*.xml"))
for path in all_xml:
    ET.parse(path)

checks = {
    "fragment_trip_list.xml": ("rv_spots", ("btn_enter", "btn_refresh", "btn_warnings", "btn_history", "btn_logout")),
    "fragment_trip_detail.xml": ("rv_steps", ("btn_track", "btn_play_pause", "btn_manual_select", "btn_manual_arrive", "btn_navigate", "btn_warnings", "btn_primary", "btn_guide_text", "btn_route_details", "btn_all_steps", "btn_refresh_route", "btn_location_settings", "btn_location_service")),
}
for name, (list_id, controls) in checks.items():
    root = ET.parse(root_dir / "res/layout" / name).getroot()
    assert root.tag == "androidx.core.widget.NestedScrollView", (name, "root is not scrollable")
    assert root.get(android + "fillViewport") == "true", name
    assert len(root) == 1 and root[0].tag == "LinearLayout", (name, "scroll root must have one content child")
    assert root[0].get(android + "layout_height") == "wrap_content", name
    ids = {node.get(android + "id", "").removeprefix("@+id/"): node for node in root.iter()}
    recycler = ids[list_id]
    assert recycler.get(android + "layout_height") == "wrap_content", (name, "list must expand with content")
    assert recycler.get(android + "layout_weight") is None, (name, "weighted list may be squeezed out")
    assert recycler.get(android + "nestedScrollingEnabled") == "false", name
    for control in controls:
        assert control in ids, (name, "missing control", control)
        assert ids[control].get(android + "layout_height") == "wrap_content", (name, control)
    if name == "fragment_trip_detail.xml":
        order = list(root.iter())
        for control in ("btn_primary", "btn_play_pause", "btn_guide_text"):
            assert order.index(ids[control]) < order.index(recycler), (control, "must be before full route list")
        assert recycler.get(android + "visibility") == "gone", "full route starts collapsed"
        assert ids["map_container"].get(android + "layout_height") == "170dp"
        for control in ("btn_play_pause", "btn_manual_select", "btn_manual_arrive"):
            assert ids[control].get(android + "layout_width") == "match_parent", control
    print(f"{name}: one scroll content child; expanding list; {len(controls)} required controls reachable in scroll hierarchy")

print(f"Parsed {len(all_xml)} XML files. Static component structure checks passed.")
