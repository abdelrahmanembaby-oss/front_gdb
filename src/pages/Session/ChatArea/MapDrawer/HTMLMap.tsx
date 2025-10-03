const HTMLMap = ({ content = "" }: { content?: string | null }) => {
  return (
    <div
      className="border rounded p-2 w-full h-[60vh] max-h-[60vh]"
      dangerouslySetInnerHTML={{ __html: content || "" }}
    />
  );
};

export default HTMLMap;
