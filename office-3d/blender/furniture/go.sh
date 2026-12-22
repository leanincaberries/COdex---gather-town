# builds ranks.glb and ranks.blend into the folder given:  sh go.sh /some/output/folder
cd "$(dirname "$0")"; mkdir -p "$1"; cat head.py helpers.py body.py tail.py > "$1/build.py"; cp slim.py "$1/"; python3 "$1/build.py" "$PWD/textures" "$1"
