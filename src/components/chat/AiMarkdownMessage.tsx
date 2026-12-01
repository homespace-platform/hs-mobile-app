// Mobile counterpart of hs-web-app/components/chat/AiMarkdownMessage.tsx (parser: @/lib/ai-markdown).
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import Icon from '@/components/Icon';
import {
  LISTING_HREF,
  SAFE_IMAGE,
  parseMarkdown,
  type MdBlock,
  type MdInline,
} from '@/lib/ai-markdown';

type OpenListing = (id: string) => void;

function TableImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <View className="h-16 w-24 overflow-hidden rounded-md border border-border bg-muted">
      {failed ? (
        <View
          accessible
          accessibilityLabel={alt}
          className="flex-1 items-center justify-center gap-0.5">
          <Icon name="image-outline" size={16} className="text-muted-foreground" />
          <Text className="text-[10px] text-muted-foreground">Chưa tải được ảnh</Text>
        </View>
      ) : (
        <Image
          source={{ uri: src }}
          accessibilityLabel={alt}
          resizeMode="cover"
          onError={() => setFailed(true)}
          className="h-full w-full"
        />
      )}
    </View>
  );
}

function Inlines({ nodes, onOpenListing }: { nodes: MdInline[]; onOpenListing: OpenListing }) {
  return (
    <>
      {nodes.map((node, index) => {
        switch (node.type) {
          case 'text':
            return <Fragment key={index}>{node.text}</Fragment>;
          case 'break':
            return <Fragment key={index}>{'\n'}</Fragment>;
          case 'strong':
            return (
              <Text key={index} className="font-semibold text-foreground">
                <Inlines nodes={node.children} onOpenListing={onOpenListing} />
              </Text>
            );
          case 'em':
            return (
              <Text key={index} className="italic">
                <Inlines nodes={node.children} onOpenListing={onOpenListing} />
              </Text>
            );
          case 'code':
            return (
              <Text key={index} className="font-mono bg-muted text-xs text-primary">
                {` ${node.text} `}
              </Text>
            );
          case 'image':
            // Images only appear inside table cells (InlineBlock); inline text keeps the alt text.
            return null;
          case 'link': {
            const listing = LISTING_HREF.test(node.href);
            const external = /^https?:\/\//i.test(node.href);
            return (
              <Text
                key={index}
                accessibilityRole="link"
                onPress={
                  listing
                    ? () => onOpenListing(node.href.slice('/rent/'.length).toLowerCase())
                    : external
                      ? () => void Linking.openURL(node.href).catch(() => undefined)
                      : undefined
                }
                className={listing ? 'font-semibold text-primary' : 'text-primary underline'}>
                <Inlines nodes={node.children} onOpenListing={onOpenListing} />
                {listing ? ' ↗' : ''}
              </Text>
            );
          }
        }
      })}
    </>
  );
}

/** Table cells may hold images (optionally linked to a listing) next to text. */
function Cell({
  nodes,
  header,
  first,
  onOpenListing,
}: {
  nodes: MdInline[];
  header?: boolean;
  first?: boolean;
  onOpenListing: OpenListing;
}) {
  const images: { src: string; alt: string; href?: string }[] = [];
  const text: MdInline[] = [];
  for (const node of nodes) {
    if (node.type === 'image') images.push(node);
    else if (node.type === 'link' && node.children.some((child) => child.type === 'image')) {
      for (const child of node.children)
        if (child.type === 'image') images.push({ ...child, href: node.href });
    } else text.push(node);
  }
  return (
    <View
      className={`border-b border-border px-2.5 py-2 ${header ? 'bg-muted' : 'bg-surface'} ${first ? 'w-28 border-r' : 'w-36'}`}>
      {images
        .filter((image) => SAFE_IMAGE.test(image.src))
        .map((image, index) =>
          image.href && LISTING_HREF.test(image.href) ? (
            <Pressable
              key={index}
              accessibilityRole="link"
              accessibilityLabel={image.alt || 'Ảnh tin đăng'}
              onPress={() => onOpenListing(image.href!.slice('/rent/'.length).toLowerCase())}>
              <TableImage src={image.src} alt={image.alt || 'Ảnh tin đăng'} />
            </Pressable>
          ) : (
            <TableImage key={index} src={image.src} alt={image.alt || 'Ảnh tin đăng'} />
          )
        )}
      {text.length ? (
        <Text
          selectable
          className={`text-xs ${header ? 'font-semibold text-foreground' : first ? 'font-medium text-muted-foreground' : 'text-foreground'}`}>
          <Inlines nodes={text} onOpenListing={onOpenListing} />
        </Text>
      ) : null}
    </View>
  );
}

function Block({
  block,
  onOpenListing,
}: {
  block: MdBlock;
  onOpenListing: OpenListing;
}): ReactNode {
  switch (block.type) {
    case 'heading':
      return (
        <Text
          selectable
          accessibilityRole="header"
          className={
            block.level === 1
              ? 'mb-1.5 mt-3 border-b border-border pb-1 text-base font-bold text-foreground'
              : block.level === 2
                ? 'mb-1 mt-2.5 text-sm font-bold text-foreground'
                : 'mb-1 mt-2 text-sm font-semibold text-foreground'
          }>
          <Inlines nodes={block.children} onOpenListing={onOpenListing} />
        </Text>
      );
    case 'paragraph':
      return (
        <Text selectable className="mb-2 text-sm leading-5 text-foreground">
          <Inlines nodes={block.children} onOpenListing={onOpenListing} />
        </Text>
      );
    case 'list':
      return (
        <View className="my-2 gap-1">
          {block.items.map((item, index) => (
            <View key={index} className={`flex-row ${item.depth ? 'ml-8' : 'ml-2'}`}>
              <Text className="w-6 text-sm leading-5 text-foreground">
                {block.ordered && !item.depth ? `${block.start + index}.` : '•'}
              </Text>
              <Text selectable className="flex-1 text-sm leading-5 text-foreground">
                <Inlines nodes={item.children} onOpenListing={onOpenListing} />
              </Text>
            </View>
          ))}
        </View>
      );
    case 'blockquote':
      return (
        <View className="my-2 rounded-r border-l-2 border-primary-border bg-muted py-1 pl-3">
          {block.children.map((child, index) => (
            <Block key={index} block={child} onOpenListing={onOpenListing} />
          ))}
        </View>
      );
    case 'code':
      return (
        <ScrollView horizontal className="my-2 rounded-lg border border-border bg-muted p-3">
          <Text selectable className="font-mono text-xs text-foreground">
            {block.text}
          </Text>
        </ScrollView>
      );
    case 'hr':
      return <View className="my-3 h-px bg-border" />;
    case 'table':
      return (
        <ScrollView
          horizontal
          accessibilityLabel="Bảng thông tin"
          className="my-3 rounded-xl border border-border">
          <View>
            {[block.header, ...block.rows].map((row, rowIndex) => (
              <View key={rowIndex} className="flex-row">
                {row.map((cell, cellIndex) => (
                  <Cell
                    key={cellIndex}
                    nodes={cell}
                    header={rowIndex === 0}
                    first={cellIndex === 0}
                    onOpenListing={onOpenListing}
                  />
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
  }
}

export default function AiMarkdownMessage({
  content,
  onOpenListing,
}: {
  content: string;
  onOpenListing: OpenListing;
}) {
  const blocks = useMemo(() => parseMarkdown(content), [content]);
  return (
    <View>
      {blocks.map((block, index) => (
        <Block key={index} block={block} onOpenListing={onOpenListing} />
      ))}
    </View>
  );
}
