# Rebuilds src/assets.js from the files in public/. Run after adding or removing a picture:  python3 tools/build-assets.py
import os
root=os.path.join(os.path.dirname(__file__),'..')
files=sorted(f for f in os.listdir(os.path.join(root,'public')) if not f.startswith('.'))
out=["/* The website's files, bundled into the Worker (list rebuilt by tools/build-assets.py). */"]
out+=[f"import f{i} from '../public/{f}';" for i,f in enumerate(files)]
out.append("export default {\n"+"\n".join(f"  '/{f}': f{i}," for i,f in enumerate(files))+"\n};")
open(os.path.join(root,'src','assets.js'),'w').write("\n".join(out)+"\n")
print(len(files),'files')
