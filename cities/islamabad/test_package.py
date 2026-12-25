"""python3 -m unittest discover -s cities/islamabad -p 'test_*.py'"""
import contextlib, gzip, io, json, os, pathlib, runpy, tempfile, unittest
from unittest import mock
SCRIPT = str(pathlib.Path(__file__).resolve().with_name('package.py'))

class Package(unittest.TestCase):
    def test_the_order_files_are_listed_in_does_not_matter(self):
        # The bake leaves meta.json beside meta.json.gz, and a disk may list either one first.
        real, home = pathlib.Path.rglob, os.getcwd()
        for backwards in (False, True):
            with self.subTest(backwards=backwards), tempfile.TemporaryDirectory() as d:
                os.chdir(d)
                try:
                    src = pathlib.Path('web/public/city'); meta = json.dumps(dict(city='islamabad', tiles={'b': [[0, 0]], 'g': [[0, 0]]}, heights='x', styles=['house']))
                    for k in 'bg': (src / k).mkdir(parents=True); (src / k / '0_0.bin.gz').write_bytes(gzip.compress(gzip.compress(b'tile')))
                    (src / 'height.bin.gz').write_bytes(gzip.compress(gzip.compress(b'height')))
                    for n in ('meta.json', 'places.json'): (src / n).write_text(meta); (src / (n + '.gz')).write_bytes(gzip.compress(meta.encode()))
                    pathlib.Path('dist').mkdir(); pathlib.Path('dist/p.jpg').write_bytes(b'x'); pathlib.Path('dist/index.html').write_text('<meta property="og:image" content="https://x.test/p.jpg">')
                    with mock.patch.object(pathlib.Path, 'rglob', lambda s, g: sorted(real(s, g), reverse=backwards)), contextlib.redirect_stdout(io.StringIO()): runpy.run_path(SCRIPT)
                    for n in ('meta.json', 'places.json'): self.assertEqual(pathlib.Path('dist/city', n).read_text(), meta)
                finally: os.chdir(home)

if __name__ == '__main__': unittest.main()
