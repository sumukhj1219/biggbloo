import Signpost from "@/components/ui/Signpost";

// The post runs through the body's bottom padding, so it stands on the page's edge.
// Clipped, or the leaning sign and the pole waiting below would lengthen the page.
const Footer = () => (
  <footer className="overflow-y-clip -mb-8 pt-40 sm:-mb-16 sm:pt-56">
    <Signpost />
  </footer>
);

export default Footer;
